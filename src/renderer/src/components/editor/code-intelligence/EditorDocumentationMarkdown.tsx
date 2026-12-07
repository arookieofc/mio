import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import type { OpenIdeaMarkup } from '../../../../../shared/rpc-contract/editor/openidea-params'

const documentationComponents: Components = {
  a: ({ href, children }) => {
    if (!href || !/^https?:\/\//i.test(href)) {
      return <span>{children}</span>
    }
    return (
      <a
        href={href}
        className="text-primary underline underline-offset-2 focus-visible:outline-ring"
        onClick={(event) => {
          event.preventDefault()
          openAppHttpLink(href, { event })
        }}
        onAuxClick={(event) => event.preventDefault()}
      >
        {children}
      </a>
    )
  }
}

export function EditorDocumentationMarkdown({ markup }: { markup: OpenIdeaMarkup }) {
  if (markup.kind === 'plaintext') {
    return <p className="whitespace-pre-wrap break-words">{markup.value}</p>
  }
  return (
    <div className="break-words [&_code]:font-mono [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_p+p]:mt-2 [&_pre]:my-2 [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-2 [&_pre]:whitespace-pre-wrap [&_ul]:list-disc">
      <Markdown
        skipHtml
        disallowedElements={['img']}
        remarkPlugins={[remarkGfm]}
        components={documentationComponents}
      >
        {markup.value}
      </Markdown>
    </div>
  )
}
