import Head from 'expo-router/head';
import { TemplesListWeb } from '../../../screens/main/TemplesListWeb';

export default function TemplesListRoute() {
  return (
    <>
      <Head>
        <title>Templos · Lista · Lumina</title>
      </Head>
      <TemplesListWeb />
    </>
  );
}
