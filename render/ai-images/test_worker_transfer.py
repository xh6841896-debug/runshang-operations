"""模拟结果回传时的连接故障，验证补传不重复推理、不改变租约。"""

from threading import Event
import unittest
from unittest.mock import MagicMock, patch

import requests

from worker import RESULT_RETRY_DELAYS, Worker


class WorkerTransferTest(unittest.TestCase):
    def setUp(self):
        self.worker = Worker({"server": "https://example.invalid", "token": "test", "comfy_base": "."})
        self.job = {"id": "job", "lease": "lease", "source": False}
        self.lease = {"X-AI-Job-Lease": "lease"}

    def http_error(self, status):
        response = requests.Response()
        response.status_code = status
        return requests.HTTPError(response=response)

    def test_image_and_psd_survive_transient_errors_without_regenerating(self):
        # 同一份 PNG 和 PSD 在断链、TLS 中断和反代暂时故障之后仍可补传。
        failures = [requests.exceptions.SSLError("UNEXPECTED_EOF_WHILE_READING"),
                    requests.exceptions.ConnectionError("reset"), self.http_error(503), None]
        with patch.object(self.worker, "infer", return_value=(b"png", b"psd")) as infer, \
             patch.object(self.worker, "backend", side_effect=failures) as backend, \
             patch("worker.time.sleep") as sleep, self.assertLogs("runshang-ai", "WARNING"):
            self.worker.run_job(self.job)
        infer.assert_called_once()
        self.assertEqual([call.args[0] for call in sleep.call_args_list], list(RESULT_RETRY_DELAYS[:3]))
        self.assertEqual(len(backend.call_args_list), 4)
        first_files = backend.call_args_list[0].kwargs["files"]
        self.assertEqual([first_files[name][1] for name in ("png", "psd")], [b"png", b"psd"])
        for call in backend.call_args_list:
            self.assertEqual(call.args, ("POST", "/job/complete"))
            self.assertEqual(call.kwargs["headers"], self.lease)
            self.assertIs(call.kwargs["files"], first_files)

    def test_multipart_upload_allows_a_slow_result_body(self):
        # 正式站的大图请求体需要近一分钟，八秒的默认写入时限会在收到响应前断开。
        def send(method, path, *, timeout, **options):
            if timeout[0] < 65:
                raise requests.exceptions.ConnectionError("写入超时")
            self.assertLessEqual(sum(timeout), 240)

        with patch.object(self.worker, "backend", side_effect=send) as backend, \
             patch("worker.time.sleep"):
            self.worker.return_result("/job/complete", headers=self.lease,
                                      files={"png": ("image.png", b"png", "image/png")})
        backend.assert_called_once()

    def test_claimed_job_keeps_heartbeat_during_upload(self):
        # 上传挂起时，独立会话仍应先确认本机可推理，再把心跳送到正式接口。
        heartbeat_seen = Event()
        ready, heartbeat = MagicMock(), MagicMock()
        ready.__enter__.return_value = ready
        heartbeat.__enter__.return_value = heartbeat
        ready.get.return_value.status_code = 200
        ready.get.return_value.json.return_value = {"devices": [{"type": "cuda"}]}
        heartbeat.post.side_effect = lambda *args, **kwargs: heartbeat_seen.set() or MagicMock(status_code=204)
        claim = MagicMock(status_code=200)
        claim.json.return_value = self.job

        def blocked_upload(*args, **kwargs):
            self.assertTrue(heartbeat_seen.wait(2), "上传阻塞时工作机没有续发心跳")

        with patch.object(self.worker, "ensure_ready"), patch.object(self.worker, "local"), \
             patch.object(self.worker, "infer", return_value=(b"png", b"psd")), \
             patch.object(self.worker, "return_result", side_effect=blocked_upload), \
             patch.object(self.worker, "backend", side_effect=[claim, KeyboardInterrupt()]), \
             patch("worker.JOB_HEARTBEAT_INTERVAL", 0.02, create=True), \
             patch("worker.requests.Session", side_effect=[ready, heartbeat]), \
             self.assertRaises(KeyboardInterrupt):
            self.worker.serve()

        self.assertFalse(ready.trust_env)
        self.assertEqual(heartbeat.headers.__setitem__.call_args.args, ("X-AI-Worker-Token", "test"))
        self.assertEqual(heartbeat.post.call_args.args, ("https://example.invalid/api/v1/ai-worker/heartbeat",))
        self.assertFalse(heartbeat.post.call_args.kwargs["allow_redirects"])

    def test_alternate_comfy_port_is_used_for_jobs_and_progress(self):
        # 启动器绕开冲突端口时，HTTP 工作流和实时采样连接必须指向同一个本机端口。
        worker = Worker({"server": "https://example.invalid", "token": "test", "comfy_base": "."}, 18188)
        responses = [
            MagicMock(json=lambda: {"prompt_id": "queued"}),
            MagicMock(json=lambda: {"queued": {"status": {"completed": True}, "outputs": {"text": "done"}}}),
        ]
        with patch.object(worker.comfy, "request", side_effect=responses) as local, \
             patch("worker.websocket.create_connection") as socket:
            self.assertEqual(worker.execute_graph({}, MagicMock()), {"text": "done"})
        self.assertEqual(local.call_args_list[0].args, ("POST", "http://127.0.0.1:18188/prompt"))
        self.assertEqual(local.call_args_list[1].args, ("GET", "http://127.0.0.1:18188/history/queued"))
        self.assertTrue(socket.call_args.args[0].startswith("ws://127.0.0.1:18188/ws?clientId="))

    def test_job_does_not_advertise_online_when_gpu_is_unavailable(self):
        # 忙碌期间仍要检查本机 GPU，只有本机恢复才允许续正式站的在线标记。
        ready, heartbeat, stopped = MagicMock(), MagicMock(), MagicMock()
        ready.__enter__.return_value = ready
        heartbeat.__enter__.return_value = heartbeat
        ready.get.return_value.status_code = 200
        ready.get.return_value.json.side_effect = [{"devices": []}, {"devices": [{"type": "cuda"}]}]
        heartbeat.post.return_value.status_code = 204
        stopped.wait.side_effect = [False, False, True]
        with patch("worker.requests.Session", side_effect=[ready, heartbeat]), \
             self.assertLogs("runshang-ai", "WARNING"):
            self.worker.keep_job_online(stopped)
        self.assertEqual(ready.get.call_count, 2)
        self.assertEqual(ready.get.call_args.args, ("http://127.0.0.1:8188/system_stats",))
        heartbeat.post.assert_called_once()

    def test_plan_is_resent_when_reply_times_out(self):
        # 同一次方案回传重试复用已生成的成图指令。
        original = ("画面", "文案", "prompt")
        with patch.object(self.worker, "optimize", return_value=original) as optimize, \
             patch.object(self.worker, "backend", side_effect=[requests.exceptions.ReadTimeout(), None]) as backend, \
             patch("worker.time.sleep"), self.assertLogs("runshang-ai", "WARNING"):
            self.worker.run_job({**self.job, "options": {"planOnly": True}})
        optimize.assert_called_once()
        self.assertEqual(backend.call_count, 2)
        for call in backend.call_args_list:
            self.assertEqual(call.args, ("POST", "/job/plan"))
            self.assertEqual(call.kwargs["headers"], self.lease)
            self.assertEqual(call.kwargs["json"], {"text": "画面", "copy": "文案", "renderPrompt": "prompt"})

    def test_permanent_rejection_is_not_retried(self):
        for error in (self.http_error(403), self.http_error(413),
                      requests.exceptions.SSLError("CERTIFICATE_VERIFY_FAILED")):
            with self.subTest(error=error), \
                 patch.object(self.worker, "infer", return_value=(b"png", None)), \
                 patch.object(self.worker, "backend", side_effect=[error, None]) as backend, \
                 patch("worker.time.sleep") as sleep, self.assertLogs("runshang-ai", "WARNING"):
                self.worker.run_job(self.job)
            sleep.assert_not_called()
            self.assertEqual(backend.call_count, 2)
            backend.assert_called_with("POST", "/job/failed", headers=self.lease, params={"reason": "WORKER_FAILED"})

    def test_ongoing_disconnect_reports_result_transfer_failure(self):
        failures = [requests.exceptions.ConnectionError()] * (len(RESULT_RETRY_DELAYS) + 1)
        with patch.object(self.worker, "infer", return_value=(b"png", None)) as infer, \
             patch.object(self.worker, "backend", side_effect=[*failures, None]) as backend, \
             patch("worker.time.sleep"), self.assertLogs("runshang-ai", "WARNING"):
            self.worker.run_job(self.job)
        infer.assert_called_once()
        self.assertEqual(backend.call_count, len(failures) + 1)
        backend.assert_called_with("POST", "/job/failed", headers=self.lease, params={"reason": "RESULT_TRANSFER_FAILED"})


if __name__ == "__main__":
    unittest.main()
