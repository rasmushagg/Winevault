// WineVault – admin-users
// Skapar användare, byter startlösenord och tar bort användare.
// Bara den som har is_app_admin = true i tabellen profiles får använda funktionen.
// Supabase sätter SUPABASE_URL, SUPABASE_ANON_KEY och SUPABASE_SERVICE_ROLE_KEY automatiskt.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const auth = req.headers.get("Authorization") ?? "";
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await asUser.auth.getUser();
    if (!user) return json({ error: "Inte inloggad." }, 401);
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: me } = await admin.from("profiles").select("is_app_admin").eq("id", user.id).single();
    if (!me?.is_app_admin) return json({ error: "Bara appens admin får göra detta." }, 403);

    const b = await req.json();
    if (b.action === "create") {
      const username = String(b.username ?? "").trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9._-]{1,30}$/.test(username)) return json({ error: "Ogiltigt användarnamn." }, 400);
      if (String(b.password ?? "").length < 8) return json({ error: "Lösenordet måste ha minst 8 tecken." }, 400);
      const { data, error } = await admin.auth.admin.createUser({
        email: `${username}@winevault.app`, password: b.password, email_confirm: true,
        user_metadata: { username, display_name: b.display_name || username },
      });
      if (error) return json({ error: error.message }, 400);
      await admin.from("profiles").update({ display_name: b.display_name || username, must_change_pw: true }).eq("id", data.user.id);
      return json({ id: data.user.id });
    }
    if (b.action === "reset") {
      if (String(b.password ?? "").length < 8) return json({ error: "Lösenordet måste ha minst 8 tecken." }, 400);
      const { error } = await admin.auth.admin.updateUserById(b.user_id, { password: b.password });
      if (error) return json({ error: error.message }, 400);
      await admin.from("profiles").update({ must_change_pw: true }).eq("id", b.user_id);
      return json({ ok: true });
    }
    if (b.action === "delete") {
      if (b.user_id === user.id) return json({ error: "Du kan inte ta bort dig själv." }, 400);
      const { error } = await admin.auth.admin.deleteUser(b.user_id);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }
    return json({ error: "Okänd åtgärd." }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
