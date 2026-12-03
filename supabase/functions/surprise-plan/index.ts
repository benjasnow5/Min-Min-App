import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

interface ProfileRow {
  display_name?: string | null;
  status?: string | null;
  preferences?: Record<string, unknown> | null;
}

interface SuggestedPlan {
  title: string;
  description: string;
  estimated_time: string;
}

function formatProfileForPrompt(profile: ProfileRow, index: number): string {
  const name = profile.display_name || `Usuario ${index + 1}`;
  const status = profile.status || 'alegre';
  const prefs = profile.preferences && typeof profile.preferences === 'object' ? profile.preferences : {};

  const parts = [`- ${name} (estado actual: ${status})`];
  if (prefs.city) parts.push(`  Ciudad: ${prefs.city}`);
  if (Array.isArray(prefs.interests) && prefs.interests.length > 0) {
    parts.push(`  Intereses: ${prefs.interests.join(', ')}`);
  }
  if (prefs.favorite_food) parts.push(`  Comida favorita: ${prefs.favorite_food}`);
  if (prefs.budget) parts.push(`  Presupuesto: ${prefs.budget}`);
  if (prefs.avoid) parts.push(`  Evitar: ${prefs.avoid}`);

  return parts.join('\n');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const payload = await req.json().catch(() => ({}));
    const coupleId = typeof payload?.couple_id === 'string' ? payload.couple_id.trim() : '';
    const modality = payload?.modality === 'presencial' ? 'presencial' : 'distancia';

    if (!coupleId) {
      return jsonResponse({ error: 'couple_id es obligatorio' }, 400);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseKey =
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY') ?? '';

    if (!supabaseUrl || !supabaseKey) {
      return jsonResponse({ error: 'Falta configuración de Supabase en el servidor' }, 500);
    }
    if (!geminiApiKey) {
      return jsonResponse({ error: 'Falta el secreto GEMINI_API_KEY' }, 500);
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    const [profilesRes, plansRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('display_name, status, preferences')
        .eq('couple_id', coupleId),
      supabase
        .from('roulette_plans')
        .select('title')
        .eq('couple_id', coupleId)
        .order('created_at', { ascending: false })
        .limit(10),
    ]);

    const profiles: ProfileRow[] = Array.isArray(profilesRes.data) ? profilesRes.data : [];
    const recentTitles: string[] = Array.isArray(plansRes.data)
      ? plansRes.data.map((r: { title?: string }) => r.title).filter((t): t is string => Boolean(t))
      : [];

    const cities = profiles
      .map((p) => (p.preferences && typeof p.preferences.city === 'string' ? p.preferences.city.trim() : ''))
      .filter(Boolean);
    const uniqueCities = Array.from(new Set(cities));

    const todayIso = new Date().toISOString().slice(0, 10);
    const profilesSummary =
      profiles.length > 0
        ? profiles.map((p, i) => formatProfileForPrompt(p, i)).join('\n')
        : '- Pareja sin preferencias detalladas aún.';

    const avoidList =
      recentTitles.length > 0 ? recentTitles.map((t) => `- ${t}`).join('\n') : '- Ninguno todavía.';

    const localSearchInstruction =
      modality === 'presencial' && uniqueCities.length > 0
        ? `IMPORTANTE: Como la modalidad es PRESENCIAL y están en ${uniqueCities.join(' / ')}, usa Google Search para sugerir lugares, cafeterías, exposiciones o eventos reales actualmente abiertos en esa zona.`
        : modality === 'distancia'
          ? 'IMPORTANTE: La modalidad es A DISTANCIA (cada uno en su casa). Todos los planes deben poder hacerse de forma remota/online.'
          : 'IMPORTANTE: La modalidad es PRESENCIAL (juntos físicamente).';

    const prompt = `Eres el curador creativo de planes para una pareja en la app Min-Min.
Fecha actual: ${todayIso}.
Modalidad obligatoria: ${modality.toUpperCase()}.

Perfiles, estados emocionales y gustos de ambos:
${profilesSummary}

Planes previos que DEBES EVITAR repetir:
${avoidList}

${localSearchInstruction}
Adapta el nivel de energía al estado actual de ambos (si alguno está triste, de mal humor o necesita cariño, prioriza planes cálidos, tranquilos y sin fricción).

Responde ÚNICAMENTE con un objeto JSON válido (sin texto extra fuera del JSON) con exactamente 3 planes en español:
{
  "plans": [
    {
      "title": "Título corto y atractivo",
      "description": "Explicación concreta en 1-2 frases de por qué encaja con ambos hoy",
      "estimated_time": "Ej. 45 min"
    }
  ]
}`;

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
      geminiApiKey
    )}`;

    const geminiRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        //tools: [{ google_search: {} }],
        generationConfig: {
          temperature: 0.8,
        },
      }),
    });

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      console.error('[surprise-plan] Gemini API error:', geminiRes.status, errText);
      return jsonResponse({ error: 'Error consultando Gemini API' }, 502);
    }

    const geminiData = await geminiRes.json();
    const parts = geminiData?.candidates?.[0]?.content?.parts ?? [];
    const rawText = parts
      .map((part: { text?: string }) => (typeof part?.text === 'string' ? part.text : ''))
      .join('\n')
      .trim();

    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error('[surprise-plan] Respuesta sin bloque JSON:', rawText);
      return jsonResponse({ error: 'Formato de respuesta inválido desde IA' }, 502);
    }

    const parsed = JSON.parse(jsonMatch[0]);
    const rawPlans = Array.isArray(parsed?.plans) ? parsed.plans : [];
    const plans: SuggestedPlan[] = rawPlans.slice(0, 3).map((item: Record<string, unknown>) => ({
      title: String(item?.title ?? 'Plan sorpresa').trim(),
      description: String(item?.description ?? '').trim(),
      estimated_time: String(item?.estimated_time ?? '1 h').trim(),
    }));

    return jsonResponse({ plans });
  } catch (error) {
    console.error('[surprise-plan] Error inesperado:', error);
    return jsonResponse({ error: 'Error interno generando planes' }, 500);
  }
});
