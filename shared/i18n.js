// Client-side translations (English is the source language; Turkish is the second).
// UI strings use the English text as the key: t('Your turn'). Missing keys fall back to English.
import { ANY_CARD_BY_ID } from './board.js';

export const LANGS = { en: 'English', tr: 'Türkçe' };

let lang = 'en';
try {
  const saved = typeof localStorage !== 'undefined' && localStorage.getItem('hh-lang');
  if (saved && LANGS[saved]) lang = saved;
  else if (typeof navigator !== 'undefined' && /^tr\b/i.test(navigator.language || '')) lang = 'tr';
} catch { /* no storage */ }

export const getLang = () => lang;
export function setLang(l) {
  if (!LANGS[l]) return;
  lang = l;
  try { localStorage.setItem('hh-lang', l); } catch { /* ignore */ }
}

// ---------- card / place names ----------
// dat = "to the …", loc = "in the …" (Turkish case forms).
const TR_NAMES = {
  vale: 'Barones Ingrid Vale',
  holloway: 'Yüzbaşı Rhys Holloway',
  duval: 'Madam Celeste Duval',
  okoro: 'Dr. Felix Okoro',
  lindqvist: 'Profesör Hugo Lindqvist',
  hart: 'Bayan Juniper Hart',
  teacup: 'Zehirli Çay Fincanı',
  opener: 'Mektup Açacağı',
  poker: 'Şömine Maşası',
  scarf: 'İpek Eşarp',
  crossbow: 'Tatar Yayı',
  bust: 'Mermer Büst',
  greenhouse: 'Sera',
  gallery: 'Galeri',
  music: 'Müzik Odası',
  observatory: 'Gözlemevi',
  courtyard: 'Avlu',
  chapel: 'Şapel',
  trophy: 'Ödül Odası',
  cellar: 'Şarap Mahzeni',
  salon: 'Çay Salonu',
  // Classic Manor mode
  ashworth: 'Leydi Evelyn Ashworth',
  blackwood: 'Binbaşı Thomas Blackwood',
  moretti: 'Signora Lucia Moretti',
  penrose: 'Bay Arthur Penrose',
  calloway: 'Bayan Iris Calloway',
  fairfax: 'Sir Edmund Fairfax',
  rope: 'İp',
  dagger: 'Hançer',
  wrench: 'İngiliz Anahtarı',
  revolver: 'Tabanca',
  candlestick: 'Şamdan',
  leadpipe: 'Kurşun Boru',
  library: 'Kütüphane',
  ballroom: 'Balo Salonu',
  kitchen: 'Mutfak',
  study: 'Çalışma Odası',
  hall: 'Hol',
  dining: 'Yemek Odası',
  conservatory: 'Kış Bahçesi',
  billiard: 'Bilardo Odası',
  lounge: 'Oturma Odası',
};
const TR_ROOM_CASES = {
  greenhouse: { dat: 'Seraya', loc: 'Serada' },
  gallery: { dat: 'Galeriye', loc: 'Galeride' },
  music: { dat: 'Müzik Odasına', loc: 'Müzik Odasında' },
  observatory: { dat: 'Gözlemevine', loc: 'Gözlemevinde' },
  courtyard: { dat: 'Avluya', loc: 'Avluda' },
  chapel: { dat: 'Şapele', loc: 'Şapelde' },
  trophy: { dat: 'Ödül Odasına', loc: 'Ödül Odasında' },
  cellar: { dat: 'Şarap Mahzenine', loc: 'Şarap Mahzeninde' },
  salon: { dat: 'Çay Salonuna', loc: 'Çay Salonunda' },
  library: { dat: 'Kütüphaneye', loc: 'Kütüphanede' },
  ballroom: { dat: 'Balo Salonuna', loc: 'Balo Salonunda' },
  kitchen: { dat: 'Mutfağa', loc: 'Mutfakta' },
  study: { dat: 'Çalışma Odasına', loc: 'Çalışma Odasında' },
  hall: { dat: 'Hole', loc: 'Holde' },
  dining: { dat: 'Yemek Odasına', loc: 'Yemek Odasında' },
  conservatory: { dat: 'Kış Bahçesine', loc: 'Kış Bahçesinde' },
  billiard: { dat: 'Bilardo Odasına', loc: 'Bilardo Odasında' },
  lounge: { dat: 'Oturma Odasına', loc: 'Oturma Odasında' },
};

export const nm = (id) => (lang === 'tr' && TR_NAMES[id]) || ANY_CARD_BY_ID[id]?.name || String(id);
const caseOf = (id, c) => (lang === 'tr' ? TR_ROOM_CASES[id]?.[c] : null) || (lang === 'tr' ? nm(id) : 'the ' + nm(id));
export const nmDat = (id) => caseOf(id, 'dat');
export const nmLoc = (id) => caseOf(id, 'loc');
export const upper = (s) => s.toLocaleUpperCase(lang === 'tr' ? 'tr' : 'en');

/** "Suspect, with the Weapon, in the Room" */
export function triple(s, w, r) {
  return lang === 'tr'
    ? `${nm(s)}, ${nm(w)} ile, ${nmLoc(r)}`
    : `${nm(s)}, with the ${nm(w)}, in the ${nm(r)}`;
}

// ---------- UI strings ----------
const TR = {
  // home
  'Reconnecting…': 'Yeniden bağlanılıyor…',
  'A murder at midnight. Six guests. One truth.': 'Gece yarısı bir cinayet. Altı konuk. Tek gerçek.',
  'Your name': 'Adın',
  'e.g. Alex': 'örn. Ali',
  'Create a room': 'Oda kur',
  'or join with a code': 'veya kodla katıl',
  'CODE': 'KOD',
  'Join': 'Katıl',
  'How to play': 'Nasıl oynanır',
  'Enter your name first': 'Önce adını gir',
  'Invite codes have 5 letters': 'Davet kodları 5 harftir',
  'That game is no longer available': 'Bu oyun artık mevcut değil',
  'You were removed from the room': 'Odadan çıkarıldın',
  // lobby
  'Leave': 'Ayrıl',
  'Lobby': 'Lobi',
  'Rules': 'Kurallar',
  'Invite code': 'Davet kodu',
  'Share invite link': 'Davet bağlantısını paylaş',
  'Players': 'Oyuncular',
  'Choose your suspect': 'Şüphelini seç',
  'Game settings': 'Oyun ayarları',
  'Start game': 'Oyunu başlat',
  'Leave this room?': 'Bu odadan ayrılmak istiyor musun?',
  'Remove {name}?': '{name} odadan çıkarılsın mı?',
  'Join my Halcyon House game! Code: {code}': 'Halcyon House oyunuma katıl! Kod: {code}',
  'Invite link copied': 'Davet bağlantısı kopyalandı',
  'Copy this link:': 'Bu bağlantıyı kopyala:',
  'you': 'sen',
  'choosing…': 'seçiyor…',
  'host': 'sunucu',
  'offline': 'çevrimdışı',
  'Dealing': 'Dağıtım',
  'Deal all cards': 'Tüm kartları dağıt',
  'Even deal + face-up': 'Eşit dağıt + açık kartlar',
  'Dice': 'Zar',
  'Two dice': 'İki zar',
  'One die': 'Tek zar',
  'Showing cards': 'Kart gösterme',
  'Always choose': 'Her zaman ben seçeyim',
  'Auto if only one': 'Tek seçenek varsa otomatik',
  'Turn timer': 'Tur süresi',
  'Game mode': 'Oyun modu',
  'Classic Manor': 'Klasik Konak',
  'Off': 'Kapalı',
  '{n} s': '{n} sn',
  'Waiting for at least one more player… (3–6 is best)': 'En az bir oyuncu daha bekleniyor… (3–6 kişi en iyisi)',
  '{n} players ready': '{n} oyuncu hazır',
  'Waiting for {name} to start the game…': '{name} adlı oyuncunun oyunu başlatması bekleniyor…',
  // game chrome
  'Board': 'Tahta',
  'Notes': 'Notlar',
  'Cards': 'Kartlar',
  'Log': 'Kayıt',
  'Say something…': 'Bir şey yaz…',
  'Send': 'Gönder',
  '🔍 Zoom': '🔍 Yakınlaştır',
  '🔍 Fit': '🔍 Sığdır',
  'Room code: {code}': 'Oda kodu: {code}',
  '🏁 Game over': '🏁 Oyun bitti',
  'Your turn': 'Sıra sende',
  "{name}'s turn": 'Sıra: {name}',
  '🎲 It’s your turn!': '🎲 Sıra sende!',
  '{a} showed a card to you.': '{a} sana bir kart gösterdi.',
  '{a} showed a card to {b}.': '{a}, {b} adlı oyuncuya bir kart gösterdi.',
  'No one could refute!': 'Kimse çürütemedi!',
  'Waiting for <b>you</b> to show a card…': 'Senin kart göstermen bekleniyor…',
  'Waiting for {x} to show a card…': '{x} adlı oyuncunun kart göstermesi bekleniyor…',
  // actions
  '🏆 <b>{name}</b> solved the case!': '🏆 <b>{name}</b> davayı çözdü!',
  'The murderer escaped.': 'Katil kaçtı.',
  'See solution': 'Çözümü gör',
  'Play again': 'Tekrar oyna',
  'Your turn — you are in the <b>{room}</b>': 'Sıra sende — şu an <b>{room}</b> içindesin',
  '🎲 Roll dice': '🎲 Zar at',
  '⇲ Passage to {room}': '⇲ Gizli geçit → {room}',
  '🔎 Stay & suggest': '🔎 Kal ve tahmin et',
  '⚖️ Accuse': '⚖️ Suçla',
  'End turn': 'Turu bitir',
  ' — but you are blocked!': ' — ama yolun kapalı!',
  ': tap a green square or room': ': yeşil bir kareye veya odaya dokun',
  'Move up to <b>{n}</b> squares{extra}': 'En fazla <b>{n}</b> kare ilerle{extra}',
  'Move here': 'Buraya git',
  'You moved. Not in a room, so no suggestion this turn.': 'Hareket ettin. Bir odada değilsin, bu tur tahmin yok.',
  'You are in the <b>{room}</b>.': '<b>{room}</b> odasındasın.',
  '🔎 Make a suggestion': '🔎 Tahmin yürüt',
  'Waiting for <b>{name}</b> to show you a card…': '<b>{name}</b> adlı oyuncunun sana kart göstermesi bekleniyor…',
  'They are offline — auto-show': 'Çevrimdışı — otomatik göster',
  'Nobody could refute your suggestion! 🤔': 'Hiç kimse tahminini çürütemedi! 🤔',
  '{name} showed you a card (see Cards tab).': '{name} sana bir kart gösterdi (Kartlar sekmesine bak).',
  'is starting their turn': 'turuna başlıyor',
  'is moving': 'hareket ediyor',
  'has moved': 'hareket etti',
  'is in a room': 'bir odada',
  'made a suggestion': 'tahmin yürüttü',
  'is thinking…': 'düşünüyor…',
  '❌ You are out, but you still show cards. ': '❌ Oyundan çıktın ama kart göstermeye devam edersin. ',
  '🃏 Show a card': '🃏 Kart göster',
  'Auto-show for {name}': '{name} için otomatik göster',
  'Skip {name} (offline)': '{name} sırasını atla (çevrimdışı)',
  'Skip this player’s turn?': 'Bu oyuncunun sırası atlansın mı?',
  // timer
  '⏱ {n}s': '⏱ {n} sn',
  // notes
  'Tap a box to cycle: ✗ doesn’t have · ✓ has · ? maybe. Your own cards are filled in for you.': 'Kutuya dokunarak değiştir: ✗ yok · ✓ var · ? belki. Kendi kartların senin için işaretlendi.',
  'Who?': 'Kim?',
  'With what?': 'Neyle?',
  'Where?': 'Nerede?',
  'Anything you noticed…': 'Fark ettiğin her şey…',
  // cards
  'suspect': 'şüpheli',
  'weapon': 'silah',
  'room': 'oda',
  'Your cards ({n})': 'Kartların ({n})',
  'No cards': 'Kart yok',
  'Face-up cards (everyone sees these)': 'Açık kartlar (herkes görür)',
  'Cards shown to you': 'Sana gösterilen kartlar',
  'Turn {n}: <b>{by}</b> showed <b>{card}</b>': 'Tur {n}: <b>{by}</b>, <b>{card}</b> kartını gösterdi',
  'Nothing yet. Make suggestions to see other players’ cards.': 'Henüz yok. Diğer oyuncuların kartlarını görmek için tahmin yürüt.',
  'The truth (you accused wrongly)': 'Gerçek (yanlış suçladın)',
  '{n} cards': '{n} kart',
  'out': 'elendi',
  'Leave game': 'Oyundan ayrıl',
  'Leave the game? Your seat stays (others can skip your turns), but you cannot rejoin.': 'Oyundan ayrılmak istiyor musun? Yerin kalır (diğerleri sıranı atlayabilir) ama geri dönemezsin.',
  // modals
  '⚖️ Accusation': '⚖️ Suçlama',
  'If you are wrong, you are out of the game (you still show cards). You may name any room.': 'Yanılırsan oyundan elenirsin (yine de kart göstermeye devam edersin). Herhangi bir odayı söyleyebilirsin.',
  '🔎 Suggestion': '🔎 Tahmin',
  'Room: <b>{room}</b>. The suspect and weapon you name will be moved here.': 'Oda: <b>{room}</b>. Adını verdiğin şüpheli ve silah buraya taşınır.',
  'Cancel': 'İptal',
  'Accuse!': 'Suçla!',
  'Suggest': 'Tahmin et',
  'Final accusation:\n{txt}\n\nAre you sure?': 'Son suçlama:\n{txt}\n\nEmin misin?',
  '<b>{by}</b> suggested {txt}.<br>You must secretly show <b>one</b> of these cards:': '<b>{by}</b> tahmin yürüttü: {txt}.<br>Bu kartlardan <b>birini</b> gizlice göstermelisin:',
  'Show to {name}': '{name} adlı oyuncuya göster',
  '🤫 {name} shows you…': '🤫 {name} sana gösteriyor…',
  'Only you can see this. It has been added to your notes.': 'Bunu sadece sen görebilirsin. Notlarına eklendi.',
  'Got it': 'Anladım',
  '❌ Wrong accusation': '❌ Yanlış suçlama',
  'You are out of the game. Keep it secret! You will still show cards when others make suggestions.': 'Oyundan elendin. Sakın söyleme! Diğerleri tahmin yürüttüğünde kart göstermeye devam edeceksin.',
  'OK': 'Tamam',
  '🏆 {name} wins!': '🏆 {name} kazandı!',
  '🕯️ The murderer escaped': '🕯️ Katil kaçtı',
  'The case file contained:': 'Dosyada şunlar vardı:',
  'Close': 'Kapat',
  // dice
  'Rolling…': 'Zar atılıyor…',
  '{name} is rolling…': '{name} zar atıyor…',
  '🎲 Rolling…': '🎲 Zar atılıyor…',
  // big alerts
  '🃏 {name} HAS A CARD!': '🃏 {name} — KARTI VAR!',
  '{a} secretly showed a card to {b}.': '{a}, {b} adlı oyuncuya gizlice bir kart gösterdi.',
  '{a} secretly showed the card to you only!': '{a} kartı sadece sana gösterdi!',
  '😱 NO ONE COULD REFUTE!': '😱 KİMSE ÇÜRÜTEMEDİ!',
  'This might be the truth… time to accuse?': 'Bu gerçek olabilir… suçlama zamanı mı?',
  '❌ WRONG ACCUSATION!': '❌ YANLIŞ SUÇLAMA!',
  '{name} is out of the game.': '{name} oyundan elendi.',
  '🏆 CASE SOLVED!': '🏆 DAVA ÇÖZÜLDÜ!',
  '{name} found the murderer!': '{name} katili buldu!',
  '🕯️ THE MURDERER ESCAPED!': '🕯️ KATİL KAÇTI!',
  'Everyone accused wrongly.': 'Herkes yanlış suçladı.',
  'tap to close': 'kapatmak için dokun',
  // notes pens
  'Pick a pen, then tap the boxes. 🔁 cycles ✗ → ✓ → ?': 'Bir kalem seç, sonra kutulara dokun. 🔁 sırayla ✗ → ✓ → ? yapar',
  // settings
  'Settings': 'Ayarlar',
  '⚙️ Settings': '⚙️ Ayarlar',
  'Dice roll animation': 'Zar atma animasyonu',
  'Tumbling 3D dice before the result': 'Sonuçtan önce dönen 3B zarlar',
  'Big alerts & confetti': 'Büyük uyarılar ve konfeti',
  'Full-screen flashes for shown cards, accusations and wins': 'Kart gösterme, suçlama ve zafer için tam ekran efektler',
  'Sound effects': 'Ses efektleri',
  'Dice rattle and alert jingles': 'Zar sesi ve uyarı melodileri',
  'Vibration': 'Titreşim',
  'Buzz on your turn, rolls and alerts': 'Sıran gelince, zarda ve uyarılarda titreşim',
  'Saved on this device only.': 'Sadece bu cihazda saklanır.',
  // server errors
  'Game already started': 'Oyun zaten başladı',
  'Room is full': 'Oda dolu',
  'That suspect is taken': 'Bu şüpheli seçilmiş',
  'Unknown suspect': 'Bilinmeyen şüpheli',
  'Only the host can change settings': 'Ayarları sadece sunucu değiştirebilir',
  'Only the host can kick': 'Sadece sunucu oyuncu çıkarabilir',
  'Can only kick in the lobby': 'Sadece lobide oyuncu çıkarılabilir',
  'You cannot kick yourself': 'Kendini çıkaramazsın',
  'Only the host can start': 'Oyunu sadece sunucu başlatabilir',
  'Game already running': 'Oyun zaten sürüyor',
  'Need at least 2 players': 'En az 2 oyuncu gerekli',
  'Only the host can do that': 'Bunu sadece sunucu yapabilir',
  'Game is still running': 'Oyun hâlâ sürüyor',
  'Game is not running': 'Oyun çalışmıyor',
  'Not your turn': 'Sıra sende değil',
  'You cannot do that now': 'Şu an bunu yapamazsın',
  'You cannot reach that room': 'O odaya ulaşamazsın',
  'You cannot reach that square': 'O kareye ulaşamazsın',
  'Bad move': 'Geçersiz hamle',
  'No secret passage here': 'Burada gizli geçit yok',
  'You can only stay if you were summoned to this room': 'Sadece bu odaya çağrıldıysan kalabilirsin',
  'Pick a suspect and a weapon': 'Bir şüpheli ve bir silah seç',
  'Pick a suspect, weapon and room': 'Bir şüpheli, silah ve oda seç',
  'Nothing to refute': 'Çürütülecek bir şey yok',
  'It is not your turn to show a card': 'Kart gösterme sırası sende değil',
  'You must show one of the matching cards': 'Eşleşen kartlardan birini göstermelisin',
  'Only the host can skip': 'Sırayı sadece sunucu atlayabilir',
  'Nobody is refuting': 'Şu an kimse çürütmüyor',
  'Room not found — check the code': 'Oda bulunamadı — kodu kontrol et',
  'You are not in a room': 'Bir odada değilsin',
  'Unknown action': 'Bilinmeyen eylem',
  'Server error': 'Sunucu hatası',
};

/** Translate a UI string and fill {placeholders}. Values are inserted as-is (escape HTML at the call site). */
export function t(key, vars) {
  let s = (lang === 'tr' && TR[key]) || key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return s;
}
export const errText = (msg) => (lang === 'tr' && TR[msg]) || msg;

// ---------- game log (server sends {k, a}; English text is the fallback) ----------
const LOG_TR = {
  joined: a => `${a.p} katıldı`,
  left: a => `${a.p} ayrıldı`,
  reconnected: a => `${a.p} yeniden bağlandı`,
  started: a => `Oyun ${a.n} oyuncuyla başladı.` + (a.faceUp?.length ? ` Açık kartlar: ${a.faceUp.map(nm).join(', ')}.` : ''),
  lobby: () => 'Lobiye dönüldü — yeni oyuncular katılabilir',
  turn: a => `— Tur ${a.no}: ${a.p} —`,
  rolled: a => `${a.p} zar attı: ${a.dice.join(' + ')}${a.dice.length > 1 ? ' = ' + a.steps : ''}`,
  entered: a => `${a.p} ${nmDat(a.room)} girdi`,
  moved: a => `${a.p} hareket etti`,
  passage: a => `${a.p} gizli geçitten ${nmDat(a.room)} gitti`,
  stays: a => `${a.p} ${nmLoc(a.room)} kaldı`,
  suggests: a => `${a.p} tahmin yürüttü: ${triple(a.s, a.w, a.r)}`,
  cannotRefute: a => `${a.p} çürütemedi`,
  noRefute: () => 'Hiç kimse tahmini çürütemedi!',
  showed: a => `${a.p}, ${a.to} adlı oyuncuya bir kart gösterdi`,
  accuses: a => `${a.p} SUÇLUYOR: ${triple(a.s, a.w, a.r)}`,
  wrong: a => `${a.p} yanıldı ve oyundan çıktı (kart göstermeye devam eder)`,
  win: a => ({
    solved: `${a.p} davayı çözdü!`,
    last: `${a.p} ayakta kalan son dedektif ve kazandı!`,
    none: 'Herkes yanıldı — katil kaçtı!',
  }[a.kind]) + ` Çözüm: ${triple(a.s, a.w, a.r)}.`,
  skipped: a => `${a.p} adlı oyuncunun sırası atlandı`,
  timeout: a => `${a.p} süresini doldurdu`,
};
export function logText(e) {
  if (lang === 'tr' && e.k && LOG_TR[e.k]) return LOG_TR[e.k](e.a || {});
  return e.text;
}

// ---------- rules ----------
export const RULES = {
  en: `<h2>How to play</h2>
  <p>Lord Ambrose Halcyon is dead. One <b>suspect</b>, one <b>weapon</b> and one <b>room</b> were sealed in the secret case file. Every other card is dealt to the players. Be the first to name all three.</p>
  <h3>Your turn</h3><ul>
  <li><b>Roll</b> the dice and move up to that many squares (no diagonals, not through other tokens). Entering a room ends your move.</li>
  <li>Or take a <b>secret passage</b> between opposite corner rooms.</li>
  <li>Or, if someone else's suggestion moved you into a room, you may <b>stay</b> there and suggest.</li></ul>
  <h3>Suggestions</h3><p>When you enter a room you may suggest a suspect and weapon <i>in that room</i>. They're moved there. Going clockwise, the first player with any of those cards must secretly show you <b>one</b>. Everyone else only sees that a card was shown.</p>
  <h3>Accusation</h3><p>Once per game, on your turn, name any suspect, weapon and room. Right: you win. Wrong: you're out, but you still show cards.</p>
  <h3>Notebook</h3><p>Use the Notes tab to track who has what. Tap boxes to mark ✗ / ✓ / ?.</p>`,
  tr: `<h2>Nasıl oynanır</h2>
  <p>Lord Ambrose Halcyon öldü. Gizli dosyaya bir <b>şüpheli</b>, bir <b>silah</b> ve bir <b>oda</b> mühürlendi. Diğer tüm kartlar oyunculara dağıtıldı. Üçünü de ilk bilen sen ol.</p>
  <h3>Sıran</h3><ul>
  <li>Zarları <b>at</b> ve gelen sayı kadar kare ilerle (çapraz yok, başka piyonların içinden geçemezsin). Bir odaya girmek hareketini bitirir.</li>
  <li>Ya da karşı köşelerdeki odalar arasındaki <b>gizli geçidi</b> kullan.</li>
  <li>Ya da başkasının tahmini seni bir odaya taşıdıysa orada <b>kalıp</b> tahmin yürütebilirsin.</li></ul>
  <h3>Tahminler</h3><p>Bir odaya girdiğinde, <i>o odada</i> bir şüpheli ve silah için tahmin yürütebilirsin. Onlar o odaya taşınır. Saat yönünde ilerlerken bu kartlardan birine sahip ilk oyuncu sana <b>birini</b> gizlice göstermek zorundadır. Diğerleri sadece bir kart gösterildiğini görür.</p>
  <h3>Suçlama</h3><p>Oyun boyunca bir kez, kendi sıranda, herhangi bir şüpheli, silah ve oda söyle. Doğruysa kazanırsın. Yanlışsa elenirsin ama kart göstermeye devam edersin.</p>
  <h3>Not defteri</h3><p>Kimde ne olduğunu takip etmek için Notlar sekmesini kullan. Kutulara dokunarak ✗ / ✓ / ? işaretle.</p>`,
};
