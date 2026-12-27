// Quem chega sem https (por um link antigo) passa para o endereço seguro antes de a página carregar.
if (location.protocol === "http:" && location.hostname === "fogobrain.mubbgroup.com") { window.stop(); location.replace("https:" + location.href.slice(5)); }
