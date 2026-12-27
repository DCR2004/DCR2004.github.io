/* Endereço que recebe os pedidos do formulário. Vazio = o formulário não aparece no site.
   Para mudar de servidor, basta mudar este endereço. */
window.REGADR_CONTACTO = {
  endereco: 'https://cpicxujftpuyyvmazuno.supabase.co/functions/v1/regadr-contacto',
  /* chama "sim" se a base de dados responder e o aviso por e-mail estiver configurado (pergunta uma vez por visita).
     Sem isso, o formulário e as ligações para ele ficam escondidos, para ninguém escrever em vão. */
  pronto: function (sim) {
    var e = this.endereco, k = 'regadr-formulario';
    if (!e) return;
    try { if (sessionStorage.getItem(k) === e) return sim(); } catch (x) {}
    this.resposta = this.resposta || fetch(e).then(function (r) { return r.json(); }).then(function (j) { return !!(j.ok && j.correio); }).catch(function () { return false; });
    this.resposta.then(function (ok) { if (!ok) return; try { sessionStorage.setItem(k, e); } catch (x) {} sim(); });
  }
};
