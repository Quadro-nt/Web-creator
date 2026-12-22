import { PasswordResetCard } from '@/components/auth/PasswordResetCard'

/** Page the reset email links to (`#token=`), to choose a new password. */
export default function NewPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FFFFFF] px-4 py-12 text-[#0E0706]">
      <PasswordResetCard mode="confirm" />
    </main>
  )
}
