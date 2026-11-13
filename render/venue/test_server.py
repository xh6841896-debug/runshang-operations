"""验证FC签名头与应用令牌互不覆盖，未授权请求不会启动收费渲染。"""
import http.client
import threading
import unittest
from http.server import ThreadingHTTPServer
from unittest.mock import patch

import server


class AuthenticationTest(unittest.TestCase):
    def test_application_token_is_separate_from_fc_signature(self):
        with patch.object(server, "TOKEN", "a"*32), patch.object(server.subprocess, "run") as render:
            service = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
            thread = threading.Thread(target=service.serve_forever, daemon=True)
            thread.start()
            try:
                for headers, expected in [
                    ({}, 401),
                    ({"Authorization": "Bearer "+"a"*32}, 401),
                    ({"Authorization": "ACS3-HMAC-SHA256 example"}, 401),
                    ({"Authorization": "ACS3-HMAC-SHA256 example", "X-Venue-Render-Token": "a"*32}, 400),
                ]:
                    # 无效场景在鉴权后停止，确认新头已通过且无需真正调用Blender。
                    connection = http.client.HTTPConnection("127.0.0.1", service.server_port, timeout=5)
                    try:
                        # 无令牌请求无需请求体；避免Windows在服务端提前关闭未读body时重置测试连接。
                        connection.request("POST", "/render", b"{}" if expected==400 else b"", {"Content-Type": "application/json", **headers})
                        response = connection.getresponse()
                        self.assertEqual(expected, response.status)
                        response.read()
                    finally:
                        connection.close()
                render.assert_not_called()
            finally:
                service.shutdown()
                service.server_close()
                thread.join(timeout=5)


if __name__ == "__main__":
    unittest.main()
