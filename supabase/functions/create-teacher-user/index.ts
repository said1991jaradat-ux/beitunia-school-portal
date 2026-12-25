import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function getCorsHeaders(req: Request) {
  const requestedHeaders = req.headers.get("Access-Control-Request-Headers");
  return {
    "Access-Control-Allow-Origin": "https://said1991jaradat-ux.github.io",
    "Access-Control-Allow-Headers": requestedHeaders || "authorization, x-client-info, apikey, content-type, x-supabase-api-version, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin, Access-Control-Request-Headers",
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: getCorsHeaders(req) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "يجب تسجيل الدخول بحساب المدير." }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const token = authHeader.slice(7);
    const callerClient = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: userData, error: userError } = await callerClient.auth.getUser(token);
    if (userError || !userData.user) return json({ error: "جلسة الدخول غير صالحة." }, 401);
    const { data: callerProfile, error: profileError } = await callerClient.from("profiles").select("role").eq("id", userData.user.id).single();
    if (profileError || callerProfile?.role !== "admin") return json({ error: "هذه العملية متاحة للمدير فقط." }, 403);
    const body = await req.json();
    const adminClient = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const subjectIds = Array.isArray(body.subject_ids) ? [...new Set(body.subject_ids.map((x: unknown) => String(x)))] : [];
    if (!subjectIds.length || subjectIds.some((x: string) => !/^[0-9a-f-]{36}$/i.test(x))) return json({ error: "اختر مادة واحدة على الأقل." }, 400);
    const { data: subjects, error: subjectsError } = await adminClient.from("subjects").select("id").in("id", subjectIds);
    if (subjectsError || subjects?.length !== subjectIds.length) return json({ error: "توجد مادة غير صالحة أو غير موجودة." }, 400);

    if (body.action === "assign_subjects") {
      const teacherId = String(body.teacher_id ?? "");
      const { data: teacher, error: teacherError } = await adminClient.from("profiles").select("id,role").eq("id", teacherId).single();
      if (teacherError || teacher?.role !== "teacher") return json({ error: "حساب المعلم غير موجود." }, 404);
      const { error: deleteError } = await adminClient.from("teacher_subjects").delete().eq("teacher_id", teacherId);
      if (deleteError) return json({ error: "تعذر تحديث الإسنادات: " + deleteError.message }, 500);
      const rows = subjectIds.map((subject_id: string) => ({ teacher_id: teacherId, subject_id }));
      const { error: insertError } = await adminClient.from("teacher_subjects").insert(rows);
      if (insertError) return json({ error: "تعذر حفظ الإسنادات: " + insertError.message }, 500);
      return json({ success: true, teacher_id: teacherId, subject_ids: subjectIds });
    }

    if (body.action === "update_teacher") {
      const teacherId = String(body.teacher_id ?? "");
      const email = String(body.email ?? "").trim().toLowerCase();
      const full_name = String(body.full_name ?? "").trim();
      const password = String(body.password ?? "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "البريد الإلكتروني غير صالح." }, 400);
      if (!full_name || full_name.length > 120) return json({ error: "أدخل اسم المعلم بشكل صحيح." }, 400);
      if (password && password.length < 8) return json({ error: "كلمة المرور يجب أن تكون 8 أحرف على الأقل." }, 400);
      const { data: teacher, error: teacherError } = await adminClient.from("profiles").select("id,role").eq("id", teacherId).single();
      if (teacherError || teacher?.role !== "teacher") return json({ error: "حساب المعلم غير موجود." }, 404);
      const attributes: Record<string, unknown> = { email, email_confirm: true, user_metadata: { full_name, role: "teacher" } };
      if (password) attributes.password = password;
      const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(teacherId, attributes);
      if (authUpdateError) return json({ error: "تعذر تحديث بيانات الدخول: " + authUpdateError.message }, 400);
      const { error: profileUpdateError } = await adminClient.from("profiles").update({ email, full_name, ...(password ? { must_change_password: true } : {}) }).eq("id", teacherId);
      if (profileUpdateError) return json({ error: "تم تحديث بيانات الدخول لكن تعذر تحديث الملف: " + profileUpdateError.message }, 500);
      const { error: deleteError } = await adminClient.from("teacher_subjects").delete().eq("teacher_id", teacherId);
      if (deleteError) return json({ error: "تم تحديث البيانات لكن تعذر تعديل المواد: " + deleteError.message }, 500);
      const { error: insertError } = await adminClient.from("teacher_subjects").insert(subjectIds.map((subject_id: string) => ({ teacher_id: teacherId, subject_id })));
      if (insertError) return json({ error: "تم تحديث البيانات لكن تعذر حفظ المواد: " + insertError.message }, 500);
      return json({ success: true, teacher_id: teacherId, email, subject_ids: subjectIds, password_changed: !!password });
    }

    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const full_name = String(body.full_name ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\\.[^\s@]+$/.test(email)) return json({ error: "البريد الإلكتروني غير صالح." }, 400);
    if (password.length < 8) return json({ error: "كلمة المرور المؤقتة يجب أن تكون 8 أحرف على الأقل." }, 400);
    if (!full_name || full_name.length > 120) return json({ error: "أدخل اسم المعلم بشكل صحيح." }, 400);
    const { data: created, error: createError } = await adminClient.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name, role: "teacher" } });
    if (createError) return json({ error: createError.message }, 400);
    const { error: insertError } = await adminClient.from("profiles").insert({ id: created.user.id, email, full_name, role: "teacher", must_change_password: true });
    if (insertError) { await adminClient.auth.admin.deleteUser(created.user.id); return json({ error: "تعذر إنشاء ملف المعلم: " + insertError.message }, 500); }
    const { error: assignmentError } = await adminClient.from("teacher_subjects").insert(subjectIds.map((subject_id: string) => ({ teacher_id: created.user.id, subject_id })));
    if (assignmentError) {
      await adminClient.from("profiles").delete().eq("id", created.user.id);
      await adminClient.auth.admin.deleteUser(created.user.id);
      return json({ error: "تعذر إسناد المواد للمعلم: " + assignmentError.message }, 500);
    }
    return json({ success: true, user_id: created.user.id, email, subject_ids: subjectIds });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected error" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } });
}
