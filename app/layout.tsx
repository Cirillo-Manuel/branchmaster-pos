import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

import { ThemeProvider } from '@/lib/themes/theme-context'
import { ErrorHandler } from '@/components/ErrorHandler'
import AuthInitializer from '@/components/auth/AuthInitializer'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'BranchMaster POS',
  description: 'Multi-branch POS system',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="h-full w-full">
      <body className={`${inter.variable} font-sans antialiased h-full w-full`}>
        {/* AUTH MUST RUN FIRST */}
        <AuthInitializer />

        <ErrorHandler />

        <ThemeProvider>
          {children}
        </ThemeProvider>
      </body>
    </html>
  )
}
