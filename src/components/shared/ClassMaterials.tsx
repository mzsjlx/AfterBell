import { useState } from 'react';
import type { ResourceFile } from '../../types';
import { downloadMaterial } from '../../services/materialLibrary';

export function ClassMaterials({ items }: { items: ResourceFile[] }) {
  const [error, setError] = useState('');
  return <section className="surface-card p-5">
    <h2 className="text-base font-semibold">班级资料</h2>
    {!items.length && <p className="mt-3 text-sm">本班尚无共享资料。</p>}
    {items.map(r => <details key={r.id} className="py-2 text-sm"><summary className="cursor-pointer">{r.name} · {r.fileType}</summary>
      <p className="py-2">{r.summary}</p>
      <button onClick={async () => { try { await downloadMaterial(r); } catch { setError('原件读取失败，请重试。'); } }}>
        {r.attachmentName || r.textContent ? '下载原件' : '下载摘要'}
      </button></details>)}
    {error && <p role="alert">{error}</p>}
  </section>;
}
