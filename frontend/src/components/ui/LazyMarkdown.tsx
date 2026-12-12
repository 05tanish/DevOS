import { lazy, Suspense, type ComponentProps } from 'react';
import type MDEditorType from '@uiw/react-md-editor';

const MDEditorLazy = lazy(async () => {
  await Promise.all([
    import('@uiw/react-md-editor/markdown-editor.css'),
    import('@uiw/react-markdown-preview/markdown.css'),
  ]);
  return import('@uiw/react-md-editor');
});

const MarkdownPreviewLazy = lazy(async () => {
  await import('@uiw/react-markdown-preview/markdown.css');
  const mod = await import('@uiw/react-md-editor');
  return { default: mod.default.Markdown };
});

type MDEditorProps = ComponentProps<typeof MDEditorType>;
type MarkdownPreviewProps = ComponentProps<typeof MDEditorType.Markdown>;

export function LazyMDEditor(props: MDEditorProps) {
  return (
    <Suspense
      fallback={
        <div className="w-full min-h-[180px] rounded-md border border-border bg-secondary/20 flex items-center justify-center text-xs text-muted-foreground">
          Loading editor...
        </div>
      }
    >
      <MDEditorLazy {...props} />
    </Suspense>
  );
}

export function LazyMarkdownPreview(props: MarkdownPreviewProps) {
  return (
    <Suspense
      fallback={
        <div className="text-xs text-muted-foreground py-2 whitespace-pre-wrap">
          {props.source}
        </div>
      }
    >
      <MarkdownPreviewLazy {...props} />
    </Suspense>
  );
}
