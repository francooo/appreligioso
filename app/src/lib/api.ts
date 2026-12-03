const API_URL = process.env.EXPO_PUBLIC_API_URL ?? '';

export type User = {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
  tradition: string | null;
};

export type Intention = {
  id: string;
  text: string;
  tag: string | null;
  status: 'active' | 'answered';
  created_at: string;
  answered_at: string | null;
};

export type JournalEntry = {
  id: string;
  entry_date: string;
  items: string[];
  mood: string | null;
  created_at: string;
};

export type Reminder = { id: string; time: string; label: string; days: string; enabled: boolean };

export type Preferences = {
  notify_prayer: boolean;
  notify_word: boolean;
  notify_news: boolean;
  sound: string;
  vibration: boolean;
  dnd: boolean;
  dnd_start: string;
  dnd_end: string;
  city: string | null;
};

export type SavedType = 'passagem' | 'oracao' | 'reflexao' | 'plano' | 'templo';
export type SavedItem = {
  id: string;
  type: SavedType;
  key: string;
  title: string;
  subtitle: string | null;
  created_at: string;
};

export type Progress = { plan_key: string; plan_title: string; step: number; total: number; updated_at: string };

// Templos religiosos (IBGE CNEFE 2022 + Receita Federal)
export type TempleReligion =
  | 'nao_identificada'
  | 'catolica'
  | 'evangelica'
  | 'espirita'
  | 'judaica'
  | 'islamica'
  | 'budista'
  | 'matriz_africana'
  | 'outras';
export type Temple = {
  id: number;
  uf: string;
  name: string;
  address: string;
  district: string | null;
  cep: number | null;
  city: string;
  lat: number | null;
  lng: number | null;
  /** 0 sem coordenada · 1 ponto do Censo · 2 estimada pelo IBGE · 3 endereço · 4 centro do CEP */
  geo_precision: number;
  /** bits: 1 = IBGE, 2 = Receita Federal */
  sources: number;
  cnpj?: string | null;
  religion: TempleReligion;
  religion_label: string;
};
export type TemplePoint = Pick<Temple, 'id' | 'uf' | 'name' | 'religion' | 'religion_label'> & { lat: number; lng: number };
export type TempleCluster = { lat: number; lng: number; count: number; id: number | null };
export type TempleState = { uf: string; name: string; count: number };
export type TempleCity = { code: number; name: string; count: number };

export type AiKind = 'chat' | 'palavra' | 'oracao' | 'diario';
/** Oração gerada pela rotina diária (texto da IA + áudio) ou do acervo fixo (texto tradicional). */
export type Prayer = {
  id: number;
  kind: 'dia' | 'acervo';
  slot: number;
  slug: string;
  day: string;
  title: string;
  body: string;
  audio_url: string | null;
  duration_s: number | null;
};
export type AiConversation = { id: string; kind: AiKind; title: string; created_at: string; updated_at: string };
export type AiMessage = { id: string; role: 'user' | 'assistant'; content: string; created_at: string };
export type AiReply = { conversation: AiConversation; reply: string };

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function request<T>(path: string, init?: RequestInit & { token?: string | null }): Promise<T> {
  const { token, ...rest } = init ?? {};
  const res = await fetch(`${API_URL}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...rest.headers,
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.ok === false) {
    throw new ApiError(body.error ?? `Erro ${res.status}`, res.status);
  }
  return body as T;
}

export function loginWithGoogle(idToken: string) {
  return request<{ token: string; user: User }>('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
}

export function loginWithPassword(email: string, password: string) {
  return request<{ token: string; user: User }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function registerWithPassword(name: string, email: string, password: string) {
  return request<{ token: string; user: User }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
}

export function fetchMe(token: string) {
  return request<{ user: User }>('/api/auth/me', { token });
}

export async function checkApiDatabase() {
  if (!API_URL) {
    console.warn('EXPO_PUBLIC_API_URL não definida — pulando health check.');
    return;
  }
  try {
    const res = await fetch(`${API_URL}/api/health/db`);
    const body = await res.json();
    console.log(body.ok ? 'Banco conectado:' : 'Falha no banco:', body);
  } catch (err) {
    console.warn('API indisponível:', err);
  }
}
