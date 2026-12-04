import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type AppUser = {
  id: string;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  banned: boolean;
  is_admin: boolean;
  auto_admin: boolean;
};

async function assertAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error || !data) throw new Error("Acesso restrito a administradores.");
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

const OWNER_EMAIL = "tarcisiojacobsen.dev@gmail.com";
const isAutoAdmin = (email?: string | null) => (email ?? "").toLowerCase() === OWNER_EMAIL;

async function assertNotOwner(sb: any, userId: string) {
  const { data: u } = await sb.auth.admin.getUserById(userId);
  if (isAutoAdmin(u.user?.email)) throw new Error("Este usuário é o administrador principal e não pode ser alterado.");
}

export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AppUser[]> => {
    await assertAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { data, error } = await sb.auth.admin.listUsers({ perPage: 1000 });
    if (error) throw new Error(error.message);
    const { data: roles } = await sb.from("user_roles").select("user_id").eq("role", "admin");
    const admins = new Set((roles ?? []).map((r) => r.user_id));
    return data.users.map((u) => ({
      id: u.id,
      email: u.email ?? null,
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at ?? null,
      banned: !!(u as any).banned_until && new Date((u as any).banned_until) > new Date(),
      is_admin: admins.has(u.id),
      auto_admin: isAutoAdmin(u.email),
    }));
  });

export const createUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { email: string; password: string; isAdmin: boolean; nome?: string }) => {
    const nome = String(d.nome ?? "").trim().slice(0, 120);
    const email = String(d.email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("E-mail inválido.");
    if (String(d.password ?? "").length < 8) throw new Error("Senha precisa de 8+ caracteres.");
    return { email, password: String(d.password), isAdmin: !!d.isAdmin, nome };
  })
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const sb = await admin();
    const { data: created, error } = await sb.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
    });
    if (error) throw new Error(error.message);
    if ((data.isAdmin || isAutoAdmin(data.email)) && created.user) {
      await sb.from("user_roles").upsert(
        { user_id: created.user.id, role: "admin" },
        { onConflict: "user_id,role" },
      );
    }
    if (created.user) {
      const { error: rErr } = await sb.from("responsaveis").insert({
        nome: data.nome || (data.email.split("@")[0] ?? data.email),
        email: data.email,
        user_id: created.user.id,
      });
      if (rErr) {
        await sb.auth.admin.deleteUser(created.user.id);
        throw new Error("Não foi possível criar o responsável: " + rErr.message);
      }
    }
    return { ok: true };
  });

export const setUserAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; isAdmin: boolean }) => ({
    userId: String(d.userId),
    isAdmin: !!d.isAdmin,
  }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.userId === context.userId && !data.isAdmin)
      throw new Error("Você não pode remover seu próprio acesso de admin.");
    const sb = await admin();
    if (data.isAdmin) {
      const { error } = await sb
        .from("user_roles")
        .upsert({ user_id: data.userId, role: "admin" }, { onConflict: "user_id,role" });
      if (error) throw new Error(error.message);
    } else {
      await assertNotOwner(sb, data.userId);
      const { error } = await sb
        .from("user_roles")
        .delete()
        .eq("user_id", data.userId)
        .eq("role", "admin");
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const setUserBlocked = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; blocked: boolean }) => ({
    userId: String(d.userId),
    blocked: !!d.blocked,
  }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.userId === context.userId) throw new Error("Você não pode bloquear a si mesmo.");
    const sb = await admin();
    await assertNotOwner(sb, data.userId);
    const { error } = await sb.auth.admin.updateUserById(data.userId, {
      ban_duration: data.blocked ? "876000h" : "none",
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string }) => ({ userId: String(d.userId) }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.userId === context.userId) throw new Error("Você não pode excluir a si mesmo.");
    const sb = await admin();
    await assertNotOwner(sb, data.userId);
    const { error } = await sb.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setUserPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; password: string }) => {
    const password = String(d.password ?? "");
    if (password.length < 8) throw new Error("Senha precisa de 8+ caracteres.");
    if (password.length > 72) throw new Error("Senha muito longa (máx. 72 caracteres).");
    return { userId: String(d.userId), password };
  })
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.userId === context.userId)
      throw new Error("Para alterar sua própria senha, use \"Alterar minha senha\" no menu.");
    const sb = await admin();
    await assertNotOwner(sb, data.userId);
    const { error } = await sb.auth.admin.updateUserById(data.userId, { password: data.password });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
