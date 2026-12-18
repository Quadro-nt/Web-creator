import { PasswordResetCard } from '@/components/auth/PasswordResetCard'

/** Page the reset email links to (`#token=`), to choose a new password. */
export default function NewPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FAF8F5] px-4 py-12 text-[#161616]">
      <PasswordResetCard mode="confirm" />
    </main>
  )
}
