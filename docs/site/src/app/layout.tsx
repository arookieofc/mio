import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { RootProvider } from 'fumadocs-ui/provider/next'
import './globals.css'

const siteUrl = process.env.DOCS_SITE_URL

export const metadata: Metadata = {
  title: 'Mio Docs',
  description: 'Product documentation for Mio — the worktree IDE for AI coding agents.',
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  applicationName: 'Mio Docs',
  icons: {
    icon: '/docs/favicon.ico',
    shortcut: '/docs/favicon.ico'
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    ...(siteUrl ? { url: `${siteUrl}/docs` } : {}),
    siteName: 'Mio',
    title: 'Mio Docs',
    description: 'Product documentation for Mio — the worktree IDE for AI coding agents.'
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Mio Docs',
    description: 'Product documentation for Mio — the worktree IDE for AI coding agents.'
  },
  robots: {
    index: true,
    follow: true
  },
  ...(siteUrl ? { alternates: { canonical: '/docs' } } : {})
}

export default function RootLayout({
  children
}: Readonly<{
  children: ReactNode
}>) {
  return (
    <html lang="en" className="bg-background text-foreground" suppressHydrationWarning>
      <body className="font-sans antialiased" suppressHydrationWarning>
        <RootProvider search={{ enabled: false }} theme={{ defaultTheme: 'dark' }}>
          {children}
        </RootProvider>
      </body>
    </html>
  )
}
