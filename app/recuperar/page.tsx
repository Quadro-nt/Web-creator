import { PasswordResetCard } from '@/components/auth/PasswordResetCard'

/** Page to request a password-reset email. */
export default function RecoverPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FFFFFF] px-4 py-12 text-[#0E0706]">
      <PasswordResetCard mode="request" />
    </main>
  )
}
