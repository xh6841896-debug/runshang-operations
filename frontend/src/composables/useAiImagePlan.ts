import { onUnmounted, ref } from 'vue';
import { aiImages } from '../api/ai-images';

/** 预览复用工作机任务。输入变化或离开页面后，旧响应不得覆盖正在编辑的方案。 */
export function useAiImagePlan() {
  const draft = ref('');
  const copy = ref('');
  const planId = ref('');
  const ready = ref(false);
  const busy = ref(false);
  const message = ref('');
  const error = ref('');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let revision = 0;

  function clear() {
    revision++;
    clearTimeout(timer);
    draft.value = '';
    copy.value = '';
    planId.value = '';
    ready.value = false;
    busy.value = false;
    message.value = '';
    error.value = '';
  }

  async function poll(id: string, current: number) {
    try {
      const result = await aiImages.plan(id);
      if (current !== revision) return;
      if (result.status === 'PLANNED') {
        draft.value = result.text || '';
        copy.value = result.copy || '';
        // 保留预览对应的任务编号，确认时由服务端核对原方案与当前需求。
        planId.value = id;
        ready.value = true;
        busy.value = false;
        return;
      }
      if (result.status === 'FAILED') {
        // 方案整理成功后的连接故障无需修改原始描述。
        if (result.failure === 'RESULT_TRANSFER_FAILED') {
          error.value = '画面方案已整理，但多次回传失败。请等连接恢复后重试。';
        } else {
          error.value = result.failure === 'EXPANSION_UNAVAILABLE'
            ? '工作机缺少提示词模型。你可以先用「原样生成」。'
            : '暂时没能整理出画面方案。可以再补一句需求或原样生成。';
        }
        busy.value = false;
        return;
      }
      message.value = result.status === 'QUEUED' ? '方案已入队，等待工作机…' : '正在整理画面与排版文字…';
      timer = setTimeout(() => { void poll(id, current); }, 2500);
    } catch (cause) {
      if (current === revision) {
        busy.value = false;
        error.value = cause instanceof Error ? cause.message : '暂时无法读取画面方案。';
      }
    }
  }

  async function request(body: FormData) {
    clear();
    const current = revision;
    busy.value = true;
    message.value = '正在提交画面需求…';
    try {
      const id = await aiImages.createPlan(body);
      if (current === revision) void poll(id, current);
    } catch (cause) {
      if (current === revision) {
        busy.value = false;
        error.value = cause instanceof Error ? cause.message : '暂时无法提交画面方案。';
      }
    }
  }

  onUnmounted(clear);
  return { draft, copy, planId, ready, busy, message, error, request, clear };
}
