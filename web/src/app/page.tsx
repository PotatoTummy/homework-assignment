'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { LoadingState } from '@/components/StateFeedback';

export default function HomePage() {
  const { user, initializing } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (initializing) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    router.replace(user.role === 'student' ? '/student' : '/teacher');
  }, [user, initializing, router]);

  return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <LoadingState label="Redirecting..." />
    </main>
  );
}
