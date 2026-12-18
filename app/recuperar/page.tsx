import { PasswordResetCard } from '@/components/auth/PasswordResetCard'

/** Page to request a password-reset email. */
export default function RecoverPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FAF8F5] px-4 py-12 text-[#161616]">
      <PasswordResetCard mode="request" />
    </main>
  )
}
