import { lazy, Suspense, useState, type ComponentType } from 'react';

// Boundaries belong to individual pages, so navigation and any underlying form stay mounted.
export function loadPage<P extends object>(load: () => Promise<ComponentType<P>>) {
  let resolved: ComponentType<P> | undefined;
  const create = (retry: () => void) =>
    lazy<ComponentType<P>>(async () => {
      try {
        resolved = await load();
        return { default: resolved };
      } catch {
        return {
          default: () => (
            <div className="page-loading" role="alert">
              页面加载失败<button onClick={retry}>重新加载</button>
            </div>
          ),
        };
      }
    });

  return function Deferred(props: P) {
    function retry() {
      setPage(() => create(retry));
    }
    const [Page, setPage] = useState(() => resolved ?? create(retry));
    return (
      <Suspense
        fallback={
          <div className="page-loading" role="status">
            正在打开…
          </div>
        }
      >
        <Page {...props} />
      </Suspense>
    );
  };
}
