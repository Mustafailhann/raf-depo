"use client";

import { useEffect, useState } from "react";
import { activateAccount } from "../auth-actions";

export function ActivationForm() {
  const [code, setCode] = useState("");
  useEffect(() => {
    const value = window.location.hash.slice(1);
    if (/^[a-f0-9]{32,128}$/i.test(value)) {
      setCode(value);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);
  return (
    <form action={activateAccount} className="stack">
      <label className="formlabel">
        Tek kullanımlık kurulum kodu
        <input className="input" name="activation_code" value={code}
          onChange={(event) => setCode(event.target.value)} required autoComplete="off" />
      </label>
      <label className="formlabel">
        Yeni şifre
        <input className="input" name="password" type="password" minLength={12}
          maxLength={72} autoComplete="new-password" required />
        <small>En az 12 karakter</small>
      </label>
      <button className="btn primary" type="submit">Şifreyi kaydet ve giriş yap</button>
    </form>
  );
}
