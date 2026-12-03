import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { TEXTS_PREFIX, isPlanProgress } from '../content/plans';
import { DEFAULT_TRADITION, TRADITIONS, TraditionKey, getTradition } from '../content/traditions';
import {
  AiConversation,
  AiKind,
  AiMessage,
  AiReply,
  Intention,
  JournalEntry,
  Preferences,
  Prayer,
  Progress,
  Reminder,
  SavedItem,
  SavedType,
  Temple,
  TempleCity,
  TempleCluster,
  TemplePoint,
  TempleState,
  User,
  request,
} from './api';
import { localISODate } from './format';

// Hooks de dados do usuário (React Query). Cada um usa o token da sessão atual.

function useApi() {
  const { token } = useAuth();
  return <T,>(path: string, init?: RequestInit) => request<T>(path, { ...init, token });
}

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? '';
const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

/** Tradição de fé do usuário (Católica por padrão) com todo o conteúdo dela. */
export function useTradition() {
  const { user } = useAuth();
  return getTradition(user?.tradition);
}

/** Chave da tradição do usuário ("catolica", "islamica"...). */
export function useTraditionKey(): TraditionKey {
  const { user } = useAuth();
  const key = user?.tradition as TraditionKey | undefined;
  return key && key in TRADITIONS ? key : DEFAULT_TRADITION;
}

export function useUpdateProfile() {
  const api = useApi();
  const { setUser } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: { name?: string; tradition?: string }) =>
      api<{ user: User }>('/api/profile', json('PATCH', patch)),
    onSuccess: ({ user }) => {
      setUser(user);
      qc.invalidateQueries();
    },
  });
}

// ---------- intenções ----------
export function useIntentions(status?: 'active' | 'answered') {
  const api = useApi();
  return useQuery({
    queryKey: ['intentions', status ?? 'all'],
    queryFn: () => api<{ intentions: Intention[] }>(`/api/intentions${status ? `?status=${status}` : ''}`),
    select: (d) => d.intentions,
  });
}

export function useIntentionMutations() {
  const api = useApi();
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ['intentions'] });
  return {
    create: useMutation({
      mutationFn: (v: { text: string; tag?: string | null }) =>
        api<{ intention: Intention }>('/api/intentions', json('POST', v)),
      onSuccess: done,
    }),
    update: useMutation({
      mutationFn: ({ id, ...patch }: { id: string; status?: Intention['status']; text?: string }) =>
        api<{ intention: Intention }>(`/api/intentions/${id}`, json('PATCH', patch)),
      onSuccess: done,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api(`/api/intentions/${id}`, { method: 'DELETE' }),
      onSuccess: done,
    }),
  };
}

// ---------- diário ----------
export function useJournal(params: { month?: string; q?: string; limit?: number } = {}) {
  const api = useApi();
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== '') as [string, string][]
  ).toString();
  return useQuery({
    queryKey: ['journal', params],
    queryFn: () => api<{ entries: JournalEntry[] }>(`/api/journal${qs ? `?${qs}` : ''}`),
    select: (d) => d.entries,
  });
}

export function useCreateJournalEntry() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { items: string[]; mood?: string | null }) =>
      api<{ entry: JournalEntry }>('/api/journal', json('POST', { ...v, date: localISODate() })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['journal'] }),
  });
}

export function useDeleteJournalEntry() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/api/journal/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['journal'] }),
  });
}

// ---------- salvos ----------
export function useSaved(type?: SavedType) {
  const api = useApi();
  return useQuery({
    queryKey: ['saved', type ?? 'all'],
    queryFn: () => api<{ saved: SavedItem[] }>(`/api/saved${type ? `?type=${type}` : ''}`),
    select: (d) => d.saved,
  });
}

/** Salvar/remover um item. `savedId` vem da lista de salvos (undefined = ainda não salvo). */
export function useToggleSaved() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { savedId?: string; type: SavedType; key: string; title: string; subtitle?: string | null }) =>
      v.savedId
        ? api(`/api/saved/${v.savedId}`, { method: 'DELETE' })
        : api('/api/saved', json('POST', { type: v.type, key: v.key, title: v.title, subtitle: v.subtitle })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['saved'] }),
  });
}

// ---------- progresso de leitura ----------
export function useProgress() {
  const api = useApi();
  return useQuery({
    queryKey: ['progress'],
    queryFn: () => api<{ progress: Progress[] }>('/api/progress'),
    select: (d) => d.progress,
  });
}

/** Só os planos de leitura (sem o "de onde parou" dos textos sagrados), mais recente primeiro. */
export function usePlanProgress() {
  const q = useProgress();
  return { ...q, data: q.data?.filter(isPlanProgress) };
}

/** Último livro/seção aberto nos textos sagrados da tradição atual. */
export function useLastText() {
  const q = useProgress();
  const trad = useTraditionKey();
  return { ...q, data: q.data?.find((p) => p.plan_key === `${TEXTS_PREFIX}${trad}`) };
}

export function useSaveProgress() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { plan_key: string; plan_title: string; step: number; total: number }) =>
      api<{ progress: Progress }>('/api/progress', json('PUT', v)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['progress'] }),
  });
}

// ---------- lembretes e preferências ----------
export function useReminders() {
  const api = useApi();
  return useQuery({
    queryKey: ['reminders'],
    queryFn: () => api<{ reminders: Reminder[] }>('/api/reminders'),
    select: (d) => d.reminders,
  });
}

export function useReminderMutations() {
  const api = useApi();
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ['reminders'] });
  return {
    create: useMutation({
      mutationFn: (v: { time: string; label: string; days?: string; enabled?: boolean }) =>
        api<{ reminder: Reminder }>('/api/reminders', json('POST', v)),
      onSuccess: done,
    }),
    update: useMutation({
      mutationFn: ({ id, ...patch }: { id: string } & Partial<Omit<Reminder, 'id'>>) =>
        api<{ reminder: Reminder }>(`/api/reminders/${id}`, json('PATCH', patch)),
      onMutate: async ({ id, ...patch }) => {
        // Toggle otimista na lista.
        await qc.cancelQueries({ queryKey: ['reminders'] });
        const prev = qc.getQueryData<{ reminders: Reminder[] }>(['reminders']);
        if (prev) qc.setQueryData(['reminders'], { reminders: prev.reminders.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
        return { prev };
      },
      onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(['reminders'], ctx.prev),
      onSettled: done,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api(`/api/reminders/${id}`, { method: 'DELETE' }),
      onSuccess: done,
    }),
  };
}

export function usePreferences() {
  const api = useApi();
  return useQuery({
    queryKey: ['preferences'],
    queryFn: () => api<{ preferences: Preferences }>('/api/preferences'),
    select: (d) => d.preferences,
  });
}

export function useUpdatePreferences() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<Preferences>) =>
      api<{ preferences: Preferences }>('/api/preferences', json('PATCH', patch)),
    onMutate: async (patch) => {
      // Atualização otimista: o toggle muda na hora.
      await qc.cancelQueries({ queryKey: ['preferences'] });
      const prev = qc.getQueryData<{ preferences: Preferences }>(['preferences']);
      if (prev) qc.setQueryData(['preferences'], { preferences: { ...prev.preferences, ...patch } });
      return { prev };
    },
    onError: (_e, _p, ctx) => ctx?.prev && qc.setQueryData(['preferences'], ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: ['preferences'] }),
  });
}

// ---------- IA (Groq, via backend) ----------
export function useAiConversations(kind: AiKind = 'chat') {
  const api = useApi();
  return useQuery({
    queryKey: ['ai', 'conversations', kind],
    queryFn: () => api<{ conversations: AiConversation[] }>(`/api/ai/conversations?kind=${kind}`),
    select: (d) => d.conversations,
  });
}

export function useAiConversation(id: string | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['ai', 'conversation', id],
    queryFn: () => api<{ conversation: AiConversation; messages: AiMessage[] }>(`/api/ai/conversation?id=${id}`),
    enabled: !!id,
  });
}

/** Envia uma mensagem ao Guia. Sem conversationId, começa uma conversa nova. */
export function useAiChat() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { conversationId: string | null; message: string }) => api<AiReply>('/api/ai/chat', json('POST', v)),
    onSuccess: ({ conversation }) => {
      qc.invalidateQueries({ queryKey: ['ai', 'conversation', conversation.id] });
      qc.invalidateQueries({ queryKey: ['ai', 'conversations'] });
    },
  });
}

export function useDeleteAiConversation() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/api/ai/conversation?id=${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ai', 'conversations'] }),
  });
}

/** Recursos de resposta única: reflexão da Palavra, oração a partir de intenção, reflexão do diário. */
export function useAiPalavra() {
  const api = useApi();
  return useMutation({
    mutationFn: (v: { reference: string; passage: string }) => api<AiReply>('/api/ai/palavra', json('POST', v)),
  });
}

export function useAiOracao() {
  const api = useApi();
  return useMutation({
    mutationFn: (v: { intention: string; tag?: string | null }) => api<AiReply>('/api/ai/oracao', json('POST', v)),
  });
}

export function useAiDiario() {
  const api = useApi();
  return useMutation({
    mutationFn: (v: { items: string[]; mood?: string | null }) => api<AiReply>('/api/ai/diario', json('POST', v)),
  });
}

// ---------- templos religiosos ----------
export type TempleFilter = { uf: string | null; city: number | null; religion: string; q: string };

const templeQuery = (f: Partial<TempleFilter> & Record<string, unknown>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== null && v !== undefined && v !== '' && v !== 'todas') p.set(k, String(v));
  return p.toString();
};

export function useTempleStates(religion: string) {
  const api = useApi();
  return useQuery({
    queryKey: ['temples', 'states', religion],
    queryFn: () => api<{ states: TempleState[] }>(`/api/temples/states?${templeQuery({ religion })}`),
    select: (d) => d.states,
    staleTime: 60 * 60_000,
  });
}

export function useTempleCities(uf: string | null, religion: string) {
  const api = useApi();
  return useQuery({
    queryKey: ['temples', 'cities', uf, religion],
    queryFn: () => api<{ cities: TempleCity[] }>(`/api/temples/cities?${templeQuery({ uf, religion })}`),
    select: (d) => d.cities,
    enabled: !!uf,
    staleTime: 60 * 60_000,
  });
}

export function useTempleList(f: TempleFilter) {
  const api = useApi();
  const q = f.q.trim();
  return useInfiniteQuery({
    queryKey: ['temples', 'list', f.uf, f.city, f.religion, q],
    queryFn: ({ pageParam }) =>
      api<{ temples: Temple[]; nextPage: number | null }>(
        `/api/temples/list?${templeQuery({ uf: f.uf, city: f.city, religion: f.religion, q, page: pageParam })}`
      ),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextPage,
    enabled: !!f.uf || q.length >= 3,
    staleTime: 60 * 60_000,
  });
}

export type MapView = { bbox: [number, number, number, number]; zoom: number };

/** Templos da área visível do mapa, só do estado (e cidade) escolhidos: agrupamentos de longe, pontos de perto. */
export function useTempleMap(view: MapView | null, f: Pick<TempleFilter, 'uf' | 'city' | 'religion'>) {
  const api = useApi();
  // Arredonda a área para reaproveitar o cache entre pequenos movimentos do mapa.
  const r = (n: number) => Math.round(n * 100) / 100;
  const bbox = view?.bbox.map(r).join(',');
  const zoom = view ? Math.floor(view.zoom) : 0;
  return useQuery({
    queryKey: ['temples', 'map', bbox, zoom, f.uf, f.city, f.religion],
    queryFn: () =>
      api<{ clusters?: TempleCluster[]; points?: TemplePoint[]; truncated?: boolean }>(
        `/api/temples/map?${templeQuery({ bbox, zoom, religion: f.religion, uf: f.uf, city: f.city })}`
      ),
    enabled: !!view && !!f.uf,
    placeholderData: keepPreviousData,
    staleTime: 60 * 60_000,
  });
}

export function useTemple(id: number | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['temples', 'item', id],
    queryFn: () => api<{ temple: Temple }>(`/api/temples/item?id=${id}`),
    select: (d) => d.temple,
    enabled: !!id,
    staleTime: 60 * 60_000,
  });
}

/** Limites [w, s, e, n] do estado/cidade escolhidos (Brasil sem filtro), para enquadrar o mapa. */
export function useTempleBounds(uf: string | null, city: number | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['temples', 'bounds', uf, city],
    queryFn: () =>
      api<{ bounds: [number, number, number, number] | null }>(`/api/temples/bounds?${templeQuery({ uf, city })}`),
    select: (d) => d.bounds,
    staleTime: Infinity,
  });
}

/**
 * Orações do dia (geradas toda manhã pela rotina do GitHub Actions) e acervo da tradição.
 * Se a rotina de hoje ainda não rodou, o servidor devolve as de ontem.
 */
export function usePrayers() {
  const api = useApi();
  const trad = useTraditionKey();
  return useQuery({
    queryKey: ['prayers', trad],
    queryFn: () => api<{ daily: Prayer[]; library: Prayer[] }>(`/api/ai/prayers?tradition=${trad}`),
    // O servidor manda o caminho do áudio (/api/media?key=...): completa com o endereço da API.
    select: (d) => {
      const abs = (p: Prayer) => ({ ...p, audio_url: p.audio_url?.startsWith('/') ? `${API_BASE}${p.audio_url}` : p.audio_url });
      return { daily: d.daily.map(abs), library: d.library.map(abs) };
    },
    staleTime: 30 * 60 * 1000,
  });
}
