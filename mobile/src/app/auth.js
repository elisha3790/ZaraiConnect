/* Return address after Google sign-in: hands the one-time ticket (or the error) to the login screen. */
import { useEffect } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Loading } from '../components/ui';

export default function AuthReturn() {
  const { ticket, googleError } = useLocalSearchParams();
  useEffect(() => {
    const params = ticket ? { googleTicket: String(ticket) } : googleError ? { googleError: String(googleError) } : {};
    router.replace({ pathname: '/login', params });
  }, [ticket, googleError]);
  return <Loading />;
}
