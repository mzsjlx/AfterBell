import { useEffect, useRef, useState } from 'react';
import type { AppState, ResourceFile, ResourceFileType } from '../../types';
import { LOCAL_TEACHER, storeAttachment } from '../../services/materialLibrary';

function fileType(name: string): ResourceFileType {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (['ppt', 'pptx'].includes(ext)) return 'PPT';
  if (['doc', 'docx'].includes(ext)) return 'DOC';
  if (['mp4', 'webm'].includes(ext)) return '演示视频';
  if (ext === 'pdf') return 'PDF';
  return ['md', 'txt'].includes(ext) ? 'MD' : '其他';
}

export function MaterialUpload({ state, onSave, onCancel }: {
  state: AppState; onSave: (r: ResourceFile) => void; onCancel: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [summary, setSummary] = useState('');
  const [labels, setLabels] = useState('');
  const [kpId, setKpId] = useState(state.knowledgePoints[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return <dialog ref={dialog} onCancel={e => { e.preventDefault(); if (!busy) onCancel(); }} className="material-dialog" aria-label="上传资料">
    <form onSubmit={async e => {
      e.preventDefault();
      if (busy || !file || !name.trim()) return;
      setBusy(true);
      try {
        const id = crypto.randomUUID();
        const type = fileType(file.name);
        const textContent = type === 'MD' ? await file.slice(0, 32000).text() : undefined;
        await storeAttachment(id, file);
        onSave({
          id, name: name.trim(), fileType: type, attachmentName: file.name, textContent,
          sizeLabel: file.size < 1048576 ? Math.max(1, Math.ceil(file.size / 1024)) + ' KB' : (file.size / 1048576).toFixed(1) + ' MB',
          tags: [...new Set(labels.split(/[,，、]/).map(t => t.trim()).filter(Boolean))],
          modifiedAt: Date.now(), sizeBytes: file.size, kpId, chapter: state.knowledgePoints.find(k => k.id === kpId)?.chapter ?? '',
          ownerId: LOCAL_TEACHER, uploaderName: state.opsConfig.teacherName, source: '本校',
          uploadedAt: new Date().toLocaleDateString('zh-CN'), summary: summary.trim(),
          publishedToPlaza: false, mountedToAI: false, grants: [], likes: 0,
        });
      } catch { setError('文件未能保存，请检查浏览器可用空间后重试。'); setBusy(false); }
    }}>
      <h2>上传资料</h2>
      <label>原始文件<input type="file" required onChange={e => { const f = e.target.files?.[0] ?? null; setFile(f); setName(f?.name.replace(/\.[^.]+$/, '') ?? ''); }} /></label>
      <label>资料名称<input required value={name} onChange={e => setName(e.target.value)} /></label>
      <label>标签<input value={labels} onChange={e => setLabels(e.target.value)} placeholder="电路原理，实验教学，大二" /></label>
      <label>知识点<select value={kpId} onChange={e => setKpId(e.target.value)}>{state.knowledgePoints.map(k => <option key={k.id} value={k.id}>{k.title}</option>)}</select></label>
      <label>内容摘要<textarea value={summary} onChange={e => setSummary(e.target.value)} placeholder="例如实验目标、活动步骤；可供 AI 助教引用" /></label>
      {error && <p role="alert">{error}</p>}
      <div className="material-actions"><button type="button" disabled={busy} onClick={onCancel}>取消</button><button className="primary" disabled={busy}>{busy ? '保存中…' : '保存到资料库'}</button></div>
    </form>
  </dialog>;
}
