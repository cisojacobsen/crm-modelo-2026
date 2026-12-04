import { useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function ChangePasswordDialog({
  open,
  onOpenChange,
  email,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  email: string | null | undefined;
}) {
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirma, setConfirma] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);

  function reset() {
    setAtual("");
    setNova("");
    setConfirma("");
    setShow(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    if (nova.length < 8) { toast.error("A nova senha precisa de 8+ caracteres."); return; }
    if (nova !== confirma) { toast.error("As senhas não coincidem."); return; }
    if (nova === atual) { toast.error("A nova senha deve ser diferente da atual."); return; }
    setLoading(true);
    const { error: authErr } = await supabase.auth.signInWithPassword({ email, password: atual });
    if (authErr) {
      setLoading(false);
      { toast.error("Senha atual incorreta."); return; }
    }
    const { error } = await supabase.auth.updateUser({ password: nova });
    setLoading(false);
    if (error) { toast.error("Não foi possível alterar a senha. Tente outra senha."); return; }
    toast.success("Senha alterada com sucesso.");
    reset();
    onOpenChange(false);
  }

  const type = show ? "text" : "password";
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) reset();
        onOpenChange(v);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Alterar minha senha</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="pw-atual">Senha atual</Label>
            <Input id="pw-atual" type={type} required autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pw-nova">Nova senha</Label>
            <Input id="pw-nova" type={type} required minLength={8} placeholder="Mínimo 8 caracteres" autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pw-confirma">Confirmar nova senha</Label>
            <Input id="pw-confirma" type={type} required minLength={8} autoComplete="new-password" value={confirma} onChange={(e) => setConfirma(e.target.value)} />
          </div>
          <button type="button" className="flex items-center gap-1 text-xs text-muted-foreground" onClick={() => setShow(!show)}>
            {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {show ? "Ocultar senhas" : "Mostrar senhas"}
          </button>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={loading}>{loading ? "Salvando..." : "Salvar nova senha"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
