import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://said1991jaradat-ux.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "يجب تسجيل الدخول بحساب المدير." }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const token = authHeader.slice(7);

    const callerClient = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await callerClient.auth.getUser(token);
    if (userError || !userData.user) return json({ error: "جلسة الدخول غير صالحة." }, 401);

    const { data: callerProfile, error: profileError } = await callerClient
      .from("profiles").select("role").eq("id", userData.user.id).single();
    if (profileError || callerProfile?.role !== "admin") {
      return json({ error: "إنشاء حسابات المعلمين متاح للمدير فقط." }, 403);
    }

    const body = await req.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const full_name = String(body.full_name ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "البريد الإلكتروني غير صالح." }, 400);
    if (password.length < 8) return json({ error: "كلمة المرور المؤقتة يجب أن تكون 8 أحرف على الأقل." }, 400);
    if (!full_name || full_name.length > 120) return json({ error: "أدخل اسم المعلم بشكل صحيح." }, 400);

    const adminClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name, role: "teacher" },
    });
    if (createError) return json({ error: createError.message }, 400);

    const { error: insertError } = await adminClient.from("profiles").insert({
      id: created.user.id, email, full_name, role: "teacher", must_change_password: true,
    });
    if (insertError) {
      await adminClient.auth.admin.deleteUser(created.user.id);
      return json({ error: "تعذر إنشاء ملف المعلم: " + insertError.message }, 500);
    }
    return json({ success: true, user_id: created.user.id, email });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected error" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
