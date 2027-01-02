import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { graphql } from '../gql';
import { codeFromError, messageFromError } from '../lib/errors';
import { MeDocument } from '../lib/session';
import { Avatar } from './Avatar';
import { Button } from './Button';
import { SettingsIcon, SparkleIcon } from './Icons';
import { Logo } from './Logo';
import { ErrorState, Skeleton } from './States';
import { forgetIdeas } from '../lib/keptIdeas';
import { clearSnapshots } from '../lib/overviewSnapshot';
import { useMessages, useAccountLanguage } from '../lib/language';

const SignOutDocument = graphql(`
  mutation SignOut {
    signOut
  }
`);

/** Requires a session; renders nested routes. */
export function RequireAuth() {
  const { data, loading, error, refetch } = useQuery(MeDocument);
  const t = useMessages();
  const location = useLocation();
  useAccountLanguage(data?.me ? data.me.language : undefined);
  if (loading && !data) return <Skeleton className="m-8 h-24" />;
  // No answer isn't "signed out": the sign-in page would only fail too. A signed-out viewer gets
  // `me: null`, or UNAUTHENTICATED.
  if (!data && error && codeFromError(error) !== 'UNAUTHENTICATED')
    return (
      <main className="mx-auto max-w-3xl p-4 sm:p-8">
        <ErrorState
          message={messageFromError(error, t.common.unreachable)}
          onRetry={() => refetch()}
        />
      </main>
    );
  if (!data?.me)
    return <Navigate to={`/sign-in?next=${encodeURIComponent(location.pathname)}`} replace />;
  return <Outlet />;
}

/** Dashboard shell: top bar + routed content. */
export function AppLayout() {
  const { data } = useQuery(MeDocument);
  const client = useApolloClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [signOut] = useMutation(SignOutDocument);
  const t = useMessages();
  const me = data?.me;

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between gap-2 bg-sign px-4 py-3 text-white sm:px-8">
        <Logo onSign />
        {me && (
          <div className="flex items-center gap-1 sm:gap-3">
            <Link
              to="/settings/ai"
              aria-current={location.pathname === '/settings/ai' ? 'page' : undefined}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control px-3 text-sm sm:px-4 font-bold text-white no-underline hover:bg-white/10 hover:text-white aria-[current=page]:bg-sign-raised"
            >
              <SparkleIcon size={16} className="sm:hidden" />
              <span className="max-sm:sr-only">{t.shell.aiAssistants}</span>
            </Link>
            <Link
              to="/settings"
              aria-current={location.pathname === '/settings' ? 'page' : undefined}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control px-3 text-sm sm:px-4 font-bold text-white no-underline hover:bg-white/10 hover:text-white aria-[current=page]:bg-sign-raised"
            >
              <SettingsIcon size={16} className="sm:hidden" />
              <span className="max-sm:sr-only">{t.shell.settings}</span>
            </Link>
            <Button
              variant="ghost"
              className="text-sm text-white hover:bg-white/10"
              onClick={async () => {
                await signOut();
                await client.clearStore();
                clearSnapshots();
                forgetIdeas();
                navigate('/sign-in');
              }}
            >
              {t.shell.signOut}
            </Button>
            <span className="hidden sm:block">
              <Avatar name={me.name} index={0} size="lg" />
            </span>
          </div>
        )}
      </header>
      <Outlet />
    </div>
  );
}
