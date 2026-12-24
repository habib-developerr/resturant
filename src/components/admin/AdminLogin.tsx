import { ArrowLeft, Lock } from 'lucide-react';

type AdminLoginProps = {
  restaurantName: string;
  onSignIn: () => void;
  onBackHome: () => void;
  loading: boolean;
  error: string | null;
  signedInUnauthorizedEmail?: string | null;
  onSignOut?: () => void;
};

export function AdminLogin({
  restaurantName,
  onSignIn,
  onBackHome,
  loading,
  error,
  signedInUnauthorizedEmail,
  onSignOut,
}: AdminLoginProps) {
  return (
    <div className="min-h-screen bg-[#20201D] text-neutral-100 flex flex-col justify-between px-6 py-10">
      <div className="max-w-md w-full mx-auto flex items-center justify-between text-xs text-neutral-400">
        <span className="font-medium tracking-wide text-neutral-200">{restaurantName}</span>
        <span>Staff Access</span>
      </div>

      <main className="w-full max-w-sm mx-auto space-y-8 py-12">
        <div className="space-y-2.5">
          <div className="inline-flex items-center gap-2 text-xs text-neutral-400">
            <Lock className="w-3.5 h-3.5" />
            <span>Management Portal</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Sign in to dashboard
          </h1>
          <p className="text-sm text-neutral-400 leading-relaxed">
            Use your authorized owner or staff account to manage orders, menus, inventory, and reservations.
          </p>
        </div>

        {error && (
          <div className="p-3 bg-red-950/60 border border-red-800 text-red-200 text-xs rounded-md">
            {error}
          </div>
        )}

        {signedInUnauthorizedEmail ? (
          <div className="space-y-4">
            <div className="p-3.5 bg-amber-950/50 border border-amber-800 text-amber-200 text-xs rounded-md leading-relaxed">
              <span className="font-medium text-white">{signedInUnauthorizedEmail}</span> does not have staff access. Ask the restaurant owner to add this email under Settings.
            </div>
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="w-full h-11 border border-neutral-700 text-sm font-medium text-neutral-100 hover:bg-neutral-800 rounded-md transition-colors"
              >
                Sign out and switch account
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={onSignIn}
            className="w-full h-11 px-5 bg-[#D96B38] hover:bg-[#BE592A] active:scale-[0.98] disabled:opacity-60 text-white text-sm font-medium rounded-md transition-[background-color,transform] duration-200"
          >
            {loading ? 'Signing in...' : 'Continue with Google'}
          </button>
        )}

        <div className="pt-4 border-t border-neutral-800">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to restaurant website</span>
          </button>
        </div>
      </main>

      <footer className="max-w-md w-full mx-auto text-center text-[11px] text-neutral-600">
        Authorized personnel only.
      </footer>
    </div>
  );
}
