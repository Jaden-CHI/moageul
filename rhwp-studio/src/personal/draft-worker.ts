import { replyRequest, readReply, type ReplyInput } from './reply-core';
import { summaryRequest, readSummary } from './summary-model';
import { CreateMLCEngine, type MLCEngine } from '@mlc-ai/web-llm';
import { draftRequest, readDraft, type Brief } from './draft-core';

const model_id = 'Qwen3-1.7B-q4f16_1-MLC';
const model = 'https://huggingface.co/mlc-ai/Qwen3-1.7B-q4f16_1-MLC/resolve/80b3abcec6c3b3f5355dc0cc99cc4fb578f192bc/';
const model_lib = new URL('./qwen3-1.7b.wasm', import.meta.url).href;
const appConfig = {model_list:[{model_id,model,model_lib,overrides:{context_window_size:4096}}]};
let engine: MLCEngine | undefined;
let loading = false;
const get = self.fetch.bind(self);
// Only fixed, read-only model resources may be fetched before receiving the brief.
self.fetch = (request,init) => {
  const r = new Request(request,init);
  const path = r.url.startsWith(model) ? r.url.slice(model.length) : '';
  if (!loading || r.method !== 'GET' || (r.url !== model_lib &&
      !/^(?:(?:mlc-chat-config|tensor-cache|ndarray-cache|tokenizer)\.json|params_shard_\d+\.bin)$/.test(path))) {
    throw Error('Unexpected model asset');
  }
  return get(r,{referrerPolicy:'no-referrer',credentials:'omit'});
};

self.onmessage = async (event: MessageEvent<{type:string;brief?:Brief;excerpts?:string[];reply?:ReplyInput}>) => {
  const {type,brief,excerpts,reply} = event.data;
  try {
    if (type==='remove') {
      // A cancelled download may have no manifest. Delete only our own cache entries.
      for (const name of await caches.keys()) {
        if (!name.startsWith('webllm/')) continue;
        const store = await caches.open(name);
        for (const req of await store.keys()) {
          if (req.url.startsWith(model) || req.url===model_lib) await store.delete(req);
        }
      }
      self.postMessage({type:'removed'});
      return;
    }
    if (type==='load' && !engine && !loading) {
      loading = true;
      engine = await CreateMLCEngine(model_id,{appConfig,logLevel:'SILENT',
        initProgressCallback:({progress})=>self.postMessage({type:'load',progress})});
      loading = false;
      self.postMessage({type:'ready'});
      return;
    }
    if (loading || !engine) return;
    const request = type==='draft' && brief ? draftRequest(brief) :
      type==='reply' && reply ? replyRequest(reply) :
      type==='summary' && excerpts?.length ? summaryRequest(excerpts) : null;
    if (!request) return;
    await engine.resetChat();
    const stream = await engine.chat.completions.create({...request,stream:true});
    let result = '', tokens = 0;
    for await (const part of stream) {
      result += part.choices[0]?.delta.content ?? '';
      if (++tokens % 10 === 0) self.postMessage({type:'writing',tokens});
    }
    await engine.resetChat();
    if (type==='summary' && excerpts) self.postMessage({type:'summary',value:readSummary(result,excerpts)});
    else if (type==='reply' && reply) self.postMessage({type:'reply',...readReply(result,reply)});
    else if (brief) self.postMessage({type:'result',values:readDraft(brief.kind,result)});
  } catch (error) {
    self.postMessage({type:'error',stage:type,reason:error instanceof Error && error.message==='number'?'number':undefined});
  }
};
