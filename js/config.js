/* ゲームの名前は index.html の <meta property="og:site_name"> から読む。
   名前を変えるときは index.html の先頭（title と og:site_name・og:title）と img/og.png を直す */
window.GAME_NAME = (document.querySelector('meta[property="og:site_name"]') || {}).content || 'ドコピン';
