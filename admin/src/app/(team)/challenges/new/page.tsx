import type { Metadata } from 'next';
import Link from 'next/link';

import { requireAdmin } from '@/lib/auth';
import {
  karachiDay,
  lastDayOfMonth,
  type CityFacts,
  type TeamChallenge,
} from '@/lib/validation/challenge';
import type { Hours } from '@/lib/validation/hours';

import { createChallenge } from '../actions';
import { ChallengeForm } from '../ChallengeForm';

export const metadata: Metadata = { title: 'Create challenge · Commotion admin' };

export default async function NewChallengePage() {
  const { supabase } = await requireAdmin();
  const [cafes, challenges] = await Promise.all([
    supabase.from('cafes').select('city, area, hours').eq('status', 'live').order('city'),
    supabase.rpc('team_challenges'),
  ]);

  const cities: CityFacts[] = [...new Set((cafes.data ?? []).map((cafe) => cafe.city))].map(
    (city) => {
      const live = (cafes.data ?? []).filter((cafe) => cafe.city === city);
      return {
        city,
        cafes: live.length,
        neighbourhoods: new Set(live.map((cafe) => cafe.area)).size,
        hours: live.map((cafe) => (cafe.hours ?? {}) as Hours),
      };
    },
  );
  const today = karachiDay();

  return (
    <>
      <div>
        <p className="crumb small">
          <Link href="/challenges">Challenges</Link>
        </p>
        <h1>Create challenge</h1>
      </div>
      <div className="card">
        {cafes.error || challenges.error ? (
          <p className="error" role="alert">
            Could not load what the form needs. Reload the page to try again.
          </p>
        ) : cities.length === 0 ? (
          <p className="empty">No café is live yet. A challenge needs a city with a live café.</p>
        ) : (
          <ChallengeForm
            action={createChallenge}
            cities={cities}
            existing={challenges.data as unknown as TeamChallenge[]}
            initial={{
              city: cities.find(({ city }) => city === 'Lahore')?.city ?? cities[0]?.city ?? '',
              starts: today,
              ends: lastDayOfMonth(today),
            }}
          />
        )}
      </div>
    </>
  );
}
