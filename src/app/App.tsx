import { Component, lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { AuthProvider, RedirectIfAuthed, RequireAuth } from '../features/auth/AuthProvider'
import { ForgotPage, LoginPage, RegisterPage, ResetPasswordPage } from '../features/auth/AuthPages'
import { LandingPage, PricingPage } from '../features/landing/LandingPage'
import DashboardPage from '../features/dashboard/DashboardPage'
import { MaterialCategoryPage, MaterialDetailPage, MaterialListPage, MaterialTrackPage } from '../features/materials/MaterialPages'
import { PackageDetailPage, PracticeCategoryPage, PracticeListPage, TryoutPage } from '../features/practice/PracticePages'
import ExamPage from '../features/exam/ExamPage'
import { ResultPage, ReviewPage } from '../features/results/ResultPages'
import { PaymentPage, PremiumPage } from '../features/payment/PaymentPages'
import { AccountPage, DevicesPage, HistoryPage, RankingPage } from '../features/account/AccountPages'
import { DeleteAccountPage, MyReportsPage } from '../features/account/AccountExtras'
import { ReviewBankPage } from '../features/practice/ReviewBankPage'
import { HelpPage, LegalPage } from '../features/support/HelpPages'
import { reportError } from '../shared/lib/monitoring'
import { ConfirmProvider, PageLoader, ToastProvider } from '../shared/ui'
import ParticipantLayout from './ParticipantLayout'

// Admin dimuat sebagai bundle terpisah agar tidak membebani peserta di HP.
const AdminApp = lazy(() => import('../features/admin/AdminApp'))
// Panel Demo (reset data, simulasi offline) tidak ikut ke build produksi.
// Kondisi ditulis langsung (bukan konstanta impor) agar bundler membuang chunk ini dari build produksi.
const DemoPanel = import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO === 'true' ? lazy(() => import('./DemoPanel')) : null

/** Error boundary: tampilkan layar pemulihan dan laporkan ke monitoring (tanpa data pribadi). */
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown, info: { componentStack?: string | null }) {
    reportError(error, { source: 'react', componentStack: info.componentStack?.slice(0, 1000) })
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="card max-w-sm p-6 text-center">
          <p className="font-bold text-navy-900">Ada yang tidak beres</p>
          <p className="mt-1 text-sm text-slate-500">Jawaban ujianmu tetap tersimpan di perangkat. Muat ulang halaman untuk melanjutkan.</p>
          <button className="btn-navy mt-4" onClick={() => location.reload()}>
            Muat ulang
          </button>
        </div>
      </div>
    )
  }
}

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <ErrorBoundary>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <ToastProvider>
      <ConfirmProvider>
        <AuthProvider>
          <ScrollTop />
          <Routes>
            {/* Publik */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/harga" element={<PricingPage />} />
            <Route path="/login" element={<RedirectIfAuthed><LoginPage /></RedirectIfAuthed>} />
            <Route path="/daftar" element={<RedirectIfAuthed><RegisterPage /></RedirectIfAuthed>} />
            <Route path="/lupa-password" element={<ForgotPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/bantuan" element={<HelpPage />} />
            <Route path="/privasi" element={<LegalPage type="privacy" />} />
            <Route path="/syarat" element={<LegalPage type="terms" />} />

            {/* Layar ujian: layar penuh tanpa navigasi */}
            <Route path="/latihan/:attemptId/kerjakan" element={<RequireAuth><ExamPage /></RequireAuth>} />
            <Route path="/tryout/:attemptId/kerjakan" element={<RequireAuth><ExamPage /></RequireAuth>} />

            {/* Peserta */}
            <Route element={<RequireAuth><ParticipantLayout /></RequireAuth>}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/materi" element={<MaterialListPage />} />
              <Route path="/materi/kategori/:cat" element={<MaterialCategoryPage />} />
              <Route path="/materi/kategori/:cat/:track" element={<MaterialTrackPage />} />
              <Route path="/materi/:slug" element={<MaterialDetailPage />} />
              <Route path="/latihan" element={<PracticeListPage />} />
              <Route path="/latihan/kategori/:cat" element={<PracticeCategoryPage />} />
              <Route path="/ulang" element={<ReviewBankPage />} />
              <Route path="/latihan/:paketId" element={<PackageDetailPage />} />
              <Route path="/tryout" element={<TryoutPage />} />
              <Route path="/hasil/:attemptId" element={<ResultPage />} />
              <Route path="/hasil/:attemptId/pembahasan" element={<ReviewPage />} />
              <Route path="/riwayat" element={<HistoryPage />} />
              <Route path="/ranking" element={<RankingPage />} />
              <Route path="/premium" element={<PremiumPage />} />
              <Route path="/premium/bayar/:paymentId" element={<PaymentPage />} />
              <Route path="/akun" element={<AccountPage />} />
              <Route path="/akun/perangkat" element={<DevicesPage />} />
              <Route path="/akun/laporan" element={<MyReportsPage />} />
              <Route path="/akun/hapus" element={<DeleteAccountPage />} />
            </Route>

            {/* Admin */}
            <Route
              path="/admin/*"
              element={
                <RequireAuth role="admin">
                  <Suspense fallback={<div className="p-8"><PageLoader /></div>}>
                    <AdminApp />
                  </Suspense>
                </RequireAuth>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          {DemoPanel && (
            <Suspense fallback={null}>
              <DemoPanel />
            </Suspense>
          )}
        </AuthProvider>
      </ConfirmProvider>
      </ToastProvider>
    </BrowserRouter>
    </ErrorBoundary>
  )
}
