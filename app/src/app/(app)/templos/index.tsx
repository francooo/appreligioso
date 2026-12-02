import Head from 'expo-router/head';
import { TemplesMapWeb } from '../../../screens/main/TemplesMapWeb';

export default function TemplesMapRoute() {
  return (
    <>
      <Head>
        <title>Templos · Mapa · Lumina</title>
      </Head>
      <TemplesMapWeb />
    </>
  );
}
