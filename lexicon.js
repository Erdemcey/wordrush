(() => {
  "use strict";

  const KOSH_URL = "https://kosh.uni-koeln.de/freedict/eng_tur/restful/entries";
  const TATOEBA_URL = "https://api.tatoeba.org/v1/sentences";
  const DICTIONARY_URL = "https://api.dictionaryapi.dev/api/v2/entries/en/";
  const CACHE_KEY = "wordrush.lexicon.senses.v1";
  const USED_KEY = "wordrush.lexicon.examples.used.v2";

  const S = (id, pos, tr, examples = []) => ({ id, pos, tr: Array.isArray(tr) ? tr : [tr], examples });
  const E = (en, tr, grammar = "Natural context") => ({ en, tr, grammar, source: "WordRush curated" });

  // High-frequency polysemous words get a hand-checked local sense pack so that
  // the app never has to guess their most common Turkish meanings.
  const CURATED = {
    fixed: [
      S("fixed-adj-set", "adjective", ["sabit", "belirlenmiş"], [
        E("The rent is fixed for the next twelve months.", "Kira önümüzdeki on iki ay boyunca sabit.", "Present Simple"),
        E("We will meet at a fixed time every Friday.", "Her cuma belirlenmiş bir saatte buluşacağız.", "Future"),
        E("The machine had been running at a fixed speed before the test ended.", "Test bitmeden önce makine sabit bir hızda çalışıyordu.", "Past Perfect Continuous")
      ]),
      S("fixed-repaired", "verb / participle", ["düzeltilmiş", "tamir edilmiş"], [
        E("The mechanic fixed the brakes before we left.", "Biz yola çıkmadan önce tamirci frenleri tamir etti.", "Past Simple"),
        E("The software bug has finally been fixed.", "Yazılım hatası sonunda düzeltildi.", "Present Perfect Passive"),
        E("If the screen were fixed today, I could use the laptop tonight.", "Ekran bugün tamir edilseydi dizüstü bilgisayarı bu akşam kullanabilirdim.", "Conditional")
      ])
    ],
    fix: [
      S("fix-repair", "verb", ["tamir etmek", "düzeltmek"], [
        E("Can you fix the broken chair before dinner?", "Akşam yemeğinden önce kırık sandalyeyi tamir edebilir misin?", "Modal"),
        E("She fixed the error as soon as she noticed it.", "Hatayı fark eder etmez düzeltti.", "Past Simple"),
        E("By tomorrow, they will have fixed the leaking pipe.", "Yarına kadar sızdıran boruyu tamir etmiş olacaklar.", "Future Perfect")
      ]),
      S("fix-arrange", "verb", ["ayarlamak", "belirlemek"], [
        E("Let's fix a date for the next meeting.", "Bir sonraki toplantı için bir tarih belirleyelim.", "Imperative"),
        E("They had fixed the price before the negotiations began.", "Görüşmeler başlamadan önce fiyatı belirlemişlerdi.", "Past Perfect")
      ])
    ],
    run: [
      S("run-move", "verb", ["koşmak"], [
        E("I usually run in the park before work.", "Genellikle işe gitmeden önce parkta koşarım.", "Present Simple"),
        E("She was running when the rain started.", "Yağmur başladığında koşuyordu.", "Past Continuous")
      ]),
      S("run-operate", "verb", ["çalıştırmak", "işletmek"], [
        E("He runs a small café near the station.", "İstasyonun yakınında küçük bir kafe işletiyor.", "Present Simple"),
        E("The program will run automatically tonight.", "Program bu gece otomatik olarak çalışacak.", "Future")
      ]),
      S("run-flow", "verb", ["akmak"], [
        E("Cold water ran down the window.", "Soğuk su pencereden aşağı aktı.", "Past Simple"),
        E("The river has run through this valley for centuries.", "Nehir yüzyıllardır bu vadiden akıyor.", "Present Perfect")
      ])
    ],
    set: [
      S("set-put", "verb", ["koymak", "yerleştirmek"], [
        E("She set the keys on the table.", "Anahtarları masanın üzerine koydu.", "Past Simple"),
        E("Please set the box beside the door.", "Lütfen kutuyu kapının yanına koy.", "Imperative")
      ]),
      S("set-adjust", "verb", ["ayarlamak"], [
        E("I set the alarm for six o'clock.", "Alarmı saat altıya ayarladım.", "Past Simple"),
        E("You should set the temperature before starting the oven.", "Fırını çalıştırmadan önce sıcaklığı ayarlamalısın.", "Modal")
      ]),
      S("set-group", "noun", ["takım", "küme", "set"], [
        E("The box contains a complete set of tools.", "Kutuda eksiksiz bir alet takımı var.", "Present Simple"),
        E("We had bought a new set of glasses before the guests arrived.", "Misafirler gelmeden önce yeni bir bardak takımı almıştık.", "Past Perfect")
      ])
    ],
    get: [
      S("get-receive", "verb", ["almak", "elde etmek"], [
        E("I got your message this morning.", "Mesajını bu sabah aldım.", "Past Simple"),
        E("You may get a better result if you try again.", "Tekrar denersen daha iyi bir sonuç elde edebilirsin.", "Modal")
      ]),
      S("get-become", "verb", ["olmak", "hale gelmek"], [
        E("It is getting colder outside.", "Dışarısı giderek soğuyor.", "Present Continuous"),
        E("She got tired after the long walk.", "Uzun yürüyüşten sonra yoruldu.", "Past Simple")
      ]),
      S("get-arrive", "verb", ["varmak", "ulaşmak"], [
        E("What time did you get home last night?", "Dün gece eve saat kaçta vardın?", "Past Simple"),
        E("We'll get there before sunset.", "Gün batmadan oraya varacağız.", "Future")
      ])
    ],
    take: [
      S("take-carry", "verb", ["almak", "götürmek"], [
        E("Take this umbrella with you.", "Bu şemsiyeyi yanında götür.", "Imperative"),
        E("She took the documents to the office yesterday.", "Belgeleri dün ofise götürdü.", "Past Simple")
      ]),
      S("take-time", "verb", ["sürmek", "zaman almak"], [
        E("The journey takes about two hours.", "Yolculuk yaklaşık iki saat sürer.", "Present Simple"),
        E("It took me a week to finish the report.", "Raporu bitirmem bir hafta sürdü.", "Past Simple")
      ]),
      S("take-use", "verb", ["kullanmak", "binmek"], [
        E("We usually take the train to the city centre.", "Şehir merkezine genellikle trenle gideriz.", "Present Simple"),
        E("You can take this medicine after dinner.", "Bu ilacı akşam yemeğinden sonra kullanabilirsin.", "Modal")
      ])
    ],
    make: [
      S("make-create", "verb", ["yapmak", "üretmek"], [
        E("They make furniture from recycled wood.", "Geri dönüştürülmüş ahşaptan mobilya yapıyorlar.", "Present Simple"),
        E("She had made dinner before I arrived.", "Ben gelmeden önce akşam yemeğini hazırlamıştı.", "Past Perfect")
      ]),
      S("make-cause", "verb", ["sebep olmak", "hale getirmek"], [
        E("That song always makes me happy.", "O şarkı beni her zaman mutlu eder.", "Present Simple"),
        E("The delay made the situation more difficult.", "Gecikme durumu daha zor hale getirdi.", "Past Simple")
      ])
    ],
    break: [
      S("break-damage", "verb", ["kırmak", "bozmak"], [
        E("Be careful not to break the glass.", "Bardağı kırmamaya dikkat et.", "Infinitive"),
        E("My phone broke while I was travelling.", "Seyahat ederken telefonum bozuldu.", "Past Simple")
      ]),
      S("break-stop", "verb", ["kesmek", "sona erdirmek"], [
        E("The news broke the silence in the room.", "Haber odadaki sessizliği bozdu.", "Past Simple"),
        E("They are trying to break the cycle of violence.", "Şiddet döngüsünü kırmaya çalışıyorlar.", "Present Continuous")
      ]),
      S("break-rest", "noun", ["ara", "mola"], [
        E("Let's take a short break after this exercise.", "Bu alıştırmadan sonra kısa bir mola verelim.", "Suggestion"),
        E("We had been working for hours before the break began.", "Mola başlamadan önce saatlerdir çalışıyorduk.", "Past Perfect Continuous")
      ])
    ],
    point: [
      S("point-idea", "noun", ["nokta", "husus", "ana fikir"], [
        E("You made an important point during the meeting.", "Toplantıda önemli bir noktaya değindin.", "Past Simple"),
        E("The main point is that we need more time.", "Ana fikir, daha fazla zamana ihtiyacımız olması.", "Present Simple")
      ]),
      S("point-place", "noun", ["nokta", "yer"], [
        E("Meet me at the same point on the map.", "Haritadaki aynı noktada benimle buluş.", "Imperative"),
        E("At this point, the road becomes much narrower.", "Bu noktada yol çok daha dar hale geliyor.", "Present Simple")
      ]),
      S("point-direct", "verb", ["işaret etmek", "yöneltmek"], [
        E("She pointed at the sign above the door.", "Kapının üzerindeki tabelayı işaret etti.", "Past Simple"),
        E("The arrow is pointing toward the exit.", "Ok çıkışa doğru işaret ediyor.", "Present Continuous")
      ])
    ],
    matter: [
      S("matter-issue", "noun", ["konu", "mesele"], [
        E("We need to discuss this matter privately.", "Bu meseleyi özel olarak görüşmemiz gerekiyor.", "Present Simple"),
        E("The matter had already been resolved before the meeting.", "Konu toplantıdan önce zaten çözülmüştü.", "Past Perfect Passive")
      ]),
      S("matter-important", "verb", ["önemli olmak"], [
        E("What matters most is that everyone is safe.", "En önemli olan herkesin güvende olmasıdır.", "Present Simple"),
        E("It won't matter tomorrow.", "Yarın bunun önemi kalmayacak.", "Future")
      ])
    ],
    issue: [
      S("issue-problem", "noun", ["sorun", "mesele"], [
        E("We are still trying to solve the network issue.", "Ağ sorununu hâlâ çözmeye çalışıyoruz.", "Present Continuous"),
        E("The issue had caused several delays.", "Sorun birkaç gecikmeye neden olmuştu.", "Past Perfect")
      ]),
      S("issue-topic", "noun", ["konu", "gündem maddesi"], [
        E("Climate change is a major political issue.", "İklim değişikliği önemli bir siyasi konudur.", "Present Simple"),
        E("They will discuss the issue at tomorrow's meeting.", "Konuyu yarınki toplantıda görüşecekler.", "Future")
      ]),
      S("issue-give", "verb", ["yayınlamak", "vermek", "çıkarmak"], [
        E("The bank issued a new card last week.", "Banka geçen hafta yeni bir kart verdi.", "Past Simple"),
        E("A warning has been issued for the region.", "Bölge için bir uyarı yayımlandı.", "Present Perfect Passive")
      ])
    ],
    charge: [
      S("charge-price", "noun / verb", ["ücret", "ücret almak"], [
        E("The hotel charges extra for breakfast.", "Otel kahvaltı için ek ücret alıyor.", "Present Simple"),
        E("There was no charge for delivery.", "Teslimat için ücret yoktu.", "Past Simple")
      ]),
      S("charge-electric", "verb", ["şarj etmek"], [
        E("I need to charge my phone before we leave.", "Gitmeden önce telefonumu şarj etmem gerekiyor.", "Present Simple"),
        E("The battery had been fully charged overnight.", "Pil gece boyunca tamamen şarj edilmişti.", "Past Perfect Passive")
      ]),
      S("charge-accuse", "verb", ["suçlamak", "hakkında suçlama yöneltmek"], [
        E("The police charged him with theft.", "Polis onu hırsızlıkla suçladı.", "Past Simple"),
        E("She has been charged with breaking the law.", "Yasayı çiğnemekle suçlandı.", "Present Perfect Passive")
      ])
    ],
    light: [
      S("light-illumination", "noun", ["ışık"], [
        E("The morning light filled the room.", "Sabah ışığı odayı doldurdu.", "Past Simple"),
        E("There isn't enough light to read here.", "Burada okumak için yeterli ışık yok.", "Present Simple")
      ]),
      S("light-not-heavy", "adjective", ["hafif"], [
        E("This bag is light enough to carry all day.", "Bu çanta bütün gün taşınabilecek kadar hafif.", "Present Simple"),
        E("She had packed only light clothes for the trip.", "Gezi için yalnızca hafif kıyafetler hazırlamıştı.", "Past Perfect")
      ]),
      S("light-ignite", "verb", ["yakmak", "ateşlemek"], [
        E("He lit a candle when the power went out.", "Elektrikler kesilince bir mum yaktı.", "Past Simple"),
        E("Could you light the fire for us?", "Bizim için ateşi yakabilir misin?", "Modal")
      ])
    ],
    right: [
      S("right-correct", "adjective", ["doğru"], [
        E("Your first answer was right.", "İlk cevabın doğruydu.", "Past Simple"),
        E("If the calculation is right, we can continue.", "Hesaplama doğruysa devam edebiliriz.", "Conditional")
      ]),
      S("right-direction", "noun / adverb", ["sağ", "sağa"], [
        E("Turn right after the bridge.", "Köprüden sonra sağa dön.", "Imperative"),
        E("The pharmacy is on your right.", "Eczane sağ tarafında.", "Present Simple")
      ]),
      S("right-entitlement", "noun", ["hak"], [
        E("Everyone has the right to express an opinion.", "Herkesin görüşünü ifade etme hakkı vardır.", "Present Simple"),
        E("They had fought for the right to vote.", "Oy kullanma hakkı için mücadele etmişlerdi.", "Past Perfect")
      ])
    ],
    case: [
      S("case-situation", "noun", ["durum", "olay"], [
        E("In this case, waiting is the safest option.", "Bu durumda beklemek en güvenli seçenektir.", "Present Simple"),
        E("The doctor had never seen a similar case before.", "Doktor daha önce benzer bir vaka görmemişti.", "Past Perfect")
      ]),
      S("case-container", "noun", ["kılıf", "kutu", "çanta"], [
        E("Keep the camera in its case.", "Kamerayı kılıfında tut.", "Imperative"),
        E("She bought a new case for her glasses.", "Gözlüğü için yeni bir kılıf aldı.", "Past Simple")
      ]),
      S("case-legal", "noun", ["dava"], [
        E("The court will hear the case next month.", "Mahkeme davayı gelecek ay görecek.", "Future"),
        E("The case has attracted a lot of public attention.", "Dava kamuoyunda büyük ilgi çekti.", "Present Perfect")
      ])
    ],
    present: [
      S("present-now", "adjective / noun", ["mevcut", "şimdiki", "şu an"], [
        E("The present situation is difficult but manageable.", "Mevcut durum zor ama yönetilebilir.", "Present Simple"),
        E("At present, we don't have enough information.", "Şu anda yeterli bilgimiz yok.", "Present Simple")
      ]),
      S("present-gift", "noun", ["hediye"], [
        E("They gave her a small present for her birthday.", "Doğum günü için ona küçük bir hediye verdiler.", "Past Simple"),
        E("I have already bought your present.", "Hediyeni çoktan aldım.", "Present Perfect")
      ]),
      S("present-show", "verb", ["sunmak", "takdim etmek"], [
        E("She will present the results tomorrow.", "Sonuçları yarın sunacak.", "Future"),
        E("The award was presented to the winning team.", "Ödül kazanan takıma takdim edildi.", "Past Passive")
      ])
    ],
    record: [
      S("record-information", "noun", ["kayıt", "belge"], [
        E("The hospital keeps a record of every patient.", "Hastane her hastanın kaydını tutar.", "Present Simple"),
        E("We found the old records in a locked cabinet.", "Eski kayıtları kilitli bir dolapta bulduk.", "Past Simple")
      ]),
      S("record-best", "noun", ["rekor"], [
        E("She broke the national record last year.", "Geçen yıl ulusal rekoru kırdı.", "Past Simple"),
        E("The team may set a new record this season.", "Takım bu sezon yeni bir rekor kırabilir.", "Modal")
      ]),
      S("record-capture", "verb", ["kaydetmek"], [
        E("The camera records video in high resolution.", "Kamera yüksek çözünürlükte video kaydeder.", "Present Simple"),
        E("We had recorded the interview before the connection failed.", "Bağlantı kesilmeden önce röportajı kaydetmiştik.", "Past Perfect")
      ])
    ],
    lead: [
      S("lead-guide", "verb", ["önderlik etmek", "yol göstermek"], [
        E("She leads a team of six engineers.", "Altı mühendisten oluşan bir ekibe liderlik ediyor.", "Present Simple"),
        E("A local guide led us through the forest.", "Yerel bir rehber bizi ormanın içinden geçirdi.", "Past Simple")
      ]),
      S("lead-result", "verb", ["yol açmak", "sonuçlanmak"], [
        E("Poor planning can lead to serious problems.", "Kötü planlama ciddi sorunlara yol açabilir.", "Modal"),
        E("The discovery had led to a new line of research.", "Keşif yeni bir araştırma alanına yol açmıştı.", "Past Perfect")
      ]),
      S("lead-metal", "noun", ["kurşun"], [
        E("Old pipes were sometimes made of lead.", "Eski borular bazen kurşundan yapılırdı.", "Past Passive"),
        E("Lead can be harmful to human health.", "Kurşun insan sağlığına zararlı olabilir.", "Modal")
      ])
    ],
    address: [
      S("address-location", "noun", ["adres"], [
        E("Please write your address at the top of the form.", "Lütfen adresini formun üst kısmına yaz.", "Imperative"),
        E("I had saved the wrong address in my phone.", "Telefonuma yanlış adresi kaydetmiştim.", "Past Perfect")
      ]),
      S("address-deal", "verb", ["ele almak", "çözmeye çalışmak"], [
        E("The report addresses several important problems.", "Rapor birkaç önemli sorunu ele alıyor.", "Present Simple"),
        E("We will address the security issue in the next update.", "Güvenlik sorununu bir sonraki güncellemede ele alacağız.", "Future")
      ]),
      S("address-speak", "verb", ["hitap etmek", "konuşma yapmak"], [
        E("The president addressed the audience after the ceremony.", "Başkan törenden sonra dinleyicilere hitap etti.", "Past Simple"),
        E("She is addressing the conference this afternoon.", "Bu öğleden sonra konferansta konuşma yapıyor.", "Present Continuous")
      ])
    ],
    mean: [
      S("mean-signify", "verb", ["anlamına gelmek"], [
        E("What does this expression mean?", "Bu ifade ne anlama geliyor?", "Present Simple"),
        E("The red light had meant that we should stop.", "Kırmızı ışık durmamız gerektiği anlamına gelmişti.", "Past Perfect")
      ]),
      S("mean-intend", "verb", ["kastetmek", "niyet etmek"], [
        E("I didn't mean to hurt you.", "Seni incitmek istemedim.", "Past Simple"),
        E("What exactly do you mean by that?", "Bununla tam olarak neyi kastediyorsun?", "Present Simple")
      ]),
      S("mean-unkind", "adjective", ["kaba", "kötü niyetli"], [
        E("That was a mean thing to say.", "Bu söylenmesi kaba bir şeydi.", "Past Simple"),
        E("He can be mean when he is angry.", "Kızgın olduğunda kaba davranabilir.", "Modal")
      ])
    ],
    order: [
      S("order-sequence", "noun", ["sıra", "düzen"], [
        E("Put the files in alphabetical order.", "Dosyaları alfabetik sıraya koy.", "Imperative"),
        E("The events had occurred in a different order.", "Olaylar farklı bir sırayla gerçekleşmişti.", "Past Perfect")
      ]),
      S("order-request", "noun / verb", ["sipariş", "sipariş vermek"], [
        E("We ordered dinner online.", "Akşam yemeğini internetten sipariş ettik.", "Past Simple"),
        E("Your order will arrive tomorrow.", "Siparişin yarın gelecek.", "Future")
      ]),
      S("order-command", "noun / verb", ["emir", "emretmek"], [
        E("The officer ordered everyone to leave the area.", "Memur herkese bölgeyi terk etmesini emretti.", "Past Simple"),
        E("They had received an order to stop the operation.", "Operasyonu durdurma emri almışlardı.", "Past Perfect")
      ])
    ]
  };

  function norm(s) {
    return String(s ?? "").replace(/\u200B|\u200C|\u200D|\uFEFF/g, "").replace(/\s+/g, " ").trim();
  }

  function low(s) { return norm(s).toLocaleLowerCase("tr-TR"); }

  function loadJSON(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch { return fallback; }
  }

  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  }

  function senseKey(sense) {
    return norm(sense?.id || `${sense?.pos || "other"}:${(sense?.tr || []).join("|")}`).toLocaleLowerCase("tr-TR");
  }

  function senseLabel(sense) {
    return (sense?.tr || []).filter(Boolean).slice(0, 4).join(" / ") || "anlam bulunamadı";
  }

  function cleanTranslation(text) {
    let t = norm(text)
      .replace(/^[-–—•]+\s*/, "")
      .replace(/^\(?\d+[.)]\s*/, "")
      .replace(/\s*\[[^\]]{0,30}\]\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!t || t.length > 70) return "";
    if (/^https?:/i.test(t)) return "";
    return t;
  }

  function compactTranslations(values) {
    const seen = new Set();
    const out = [];
    for (const raw of values) {
      const t = cleanTranslation(raw);
      const k = low(t);
      if (!t || seen.has(k)) continue;
      seen.add(k);
      out.push(t);
      if (out.length >= 4) break;
    }
    return out;
  }

  function normalizePos(raw) {
    const t = low(raw);
    if (!t) return "other";
    if (t.includes("verb") || /^v\.?$/.test(t) || t === "fiil") return "verb";
    if (t.includes("noun") || /^n\.?$/.test(t) || t === "isim") return "noun";
    if (t.includes("adj") || t.includes("sıfat")) return "adjective";
    if (t.includes("adv") || t.includes("zarf")) return "adverb";
    if (t.includes("prep")) return "preposition";
    if (t.includes("conj")) return "conjunction";
    if (t.includes("pron")) return "pronoun";
    return norm(raw) || "other";
  }

  function extractXmlStrings(value, out = []) {
    if (typeof value === "string") {
      if (value.includes("<entry") || value.includes("<sense")) out.push(value);
      return out;
    }
    if (Array.isArray(value)) {
      for (const x of value) extractXmlStrings(x, out);
      return out;
    }
    if (value && typeof value === "object") {
      for (const x of Object.values(value)) extractXmlStrings(x, out);
    }
    return out;
  }

  function parseXmlSenses(xml, wantedWord) {
    const result = [];
    try {
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      const entries = [...doc.querySelectorAll("entry")];
      const targets = entries.length ? entries : [doc.documentElement];
      for (const entry of targets) {
        const orth = norm(entry.querySelector("form orth, orth")?.textContent || entry.querySelector("orth")?.textContent || "");
        if (orth && low(orth) !== low(wantedWord)) continue;
        const entryPos = normalizePos(entry.querySelector("gramGrp pos, gramGrp gram[type='pos'], pos")?.textContent || "");
        const senseNodes = [...entry.querySelectorAll(":scope > sense, sense")];
        if (!senseNodes.length) {
          const quotes = [...entry.querySelectorAll("cit[type='trans'] quote, cit[type='translation'] quote")].map(n => n.textContent);
          const tr = compactTranslations(quotes);
          if (tr.length) result.push({ id: `fd-${result.length}`, pos: entryPos, tr, source: "FreeDict" });
          continue;
        }
        for (const sense of senseNodes) {
          const pos = normalizePos(sense.querySelector("gramGrp pos, gramGrp gram[type='pos'], pos")?.textContent || entryPos);
          let quotes = [...sense.querySelectorAll("cit[type='trans'] quote, cit[type='translation'] quote")].map(n => n.textContent);
          if (!quotes.length) quotes = [...sense.querySelectorAll("cit quote")].map(n => n.textContent);
          const tr = compactTranslations(quotes);
          if (tr.length) result.push({ id: `fd-${result.length}`, pos, tr, source: "FreeDict" });
        }
      }
    } catch {}
    return result;
  }

  function mergeSenses(senses) {
    const out = [];
    for (const s of senses) {
      const tr = compactTranslations(s.tr || []);
      if (!tr.length) continue;
      const keyTokens = new Set(tr.flatMap(x => low(x).split(/[^a-zçğıöşü]+/i).filter(Boolean)));
      const same = out.find(o => {
        if (normalizePos(o.pos) !== normalizePos(s.pos)) return false;
        const toks = new Set(o.tr.flatMap(x => low(x).split(/[^a-zçğıöşü]+/i).filter(Boolean)));
        return [...keyTokens].some(t => toks.has(t));
      });
      if (same) same.tr = compactTranslations([...same.tr, ...tr]);
      else out.push({ ...s, pos: normalizePos(s.pos), tr });
    }
    return out.slice(0, 3).map((s, i) => ({ ...s, id: s.id || `sense-${i}` }));
  }

  async function fetchFreeDictSenses(word) {
    const params = new URLSearchParams({ field: "lemma", query: word.en, query_type: "term", size: "12" });
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 3200);
    try {
      const res = await fetch(`${KOSH_URL}?${params.toString()}`, { signal: ctrl.signal, cache: "no-store" });
      if (!res.ok) return [];
      const json = await res.json();
      const xmlStrings = extractXmlStrings(json);
      const senses = xmlStrings.flatMap(x => parseXmlSenses(x, word.en));
      return mergeSenses(senses);
    } catch { return []; }
    finally { clearTimeout(timeout); }
  }

  function fallbackSense(word) {
    const tr = norm(word.tr || word.meaning || "");
    return [{ id: "dataset-primary", pos: normalizePos(word.type || word.partOfSpeech || ""), tr: [tr || "anlam bulunamadı"], source: "WordRush dataset" }];
  }

  function getCache() { return loadJSON(CACHE_KEY, {}); }
  function setCache(cache) {
    const entries = Object.entries(cache).sort((a,b) => (b[1]?.touched || 0) - (a[1]?.touched || 0)).slice(0, 180);
    saveJSON(CACHE_KEY, Object.fromEntries(entries));
  }

  async function getSenses(word) {
    const k = String(word.en || "").toLowerCase();
    if (CURATED[k]) return CURATED[k].map(x => ({ ...x, tr: [...x.tr], source: "WordRush curated" }));

    const cache = getCache();
    const cached = cache[k];
    if (cached?.senses?.length) return cached.senses;

    const free = await fetchFreeDictSenses(word);
    const senses = free.length ? free : fallbackSense(word);
    cache[k] = { senses, touched: Date.now(), source: free.length ? "FreeDict" : "dataset" };
    setCache(cache);
    return senses;
  }

  function primaryLabelSync(word) {
    const k = String(word.en || "").toLowerCase();
    if (CURATED[k]?.[0]) return senseLabel(CURATED[k][0]);
    const cached = getCache()[k]?.senses?.[0];
    return cached ? senseLabel(cached) : norm(word.tr || "");
  }

  function pickQuizSense(word, senses, direction, progress) {
    if (!senses?.length) return fallbackSense(word)[0];
    // Bare EN -> TR prompts must stay unambiguous: ask the primary/general sense.
    if (direction === "en-tr") return senses[0];

    const stats = progress?.senseStats || {};
    const ranked = senses.map((s, i) => {
      const st = stats[senseKey(s)] || {};
      const correct = Number(st.correct || 0);
      const wrong = Number(st.wrong || 0);
      const seen = Number(st.seen || 0);
      return { s, i, score: correct * 3 + seen - wrong * 2 + Math.random() * 0.6 };
    }).sort((a,b) => a.score - b.score || a.i - b.i);
    return ranked[0]?.s || senses[0];
  }

  function getUsed() { return loadJSON(USED_KEY, {}); }
  function chooseCuratedExample(word, sense) {
    const examples = sense.examples || [];
    if (!examples.length) return null;
    const key = `${low(word.en)}|${senseKey(sense)}`;
    const used = getUsed();
    let ids = new Set(used[key] || []);
    let pool = examples.map((x,i) => ({...x, id:`curated-${i}`})).filter(x => !ids.has(x.id));
    if (!pool.length) { ids = new Set(); pool = examples.map((x,i) => ({...x, id:`curated-${i}`})); }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    used[key] = [...ids, pick.id].slice(-12);
    saveJSON(USED_KEY, used);
    return pick;
  }

  function flattenTranslations(x) {
    const out = [];
    const walk = v => {
      if (!v) return;
      if (Array.isArray(v)) { v.forEach(walk); return; }
      if (typeof v === "object") {
        if ((v.lang === "tur" || v.language === "tur") && v.text) out.push(v.text);
        else Object.values(v).forEach(walk);
      }
    };
    walk(x);
    return out;
  }

  function sentenceContainsWord(sentence, word) {
    const s = String(sentence || "").toLowerCase();
    const w = String(word || "").toLowerCase();
    if (s.includes(w)) return true;
    if (w.includes(" ")) return false;
    const stem = w.replace(/e$/, "");
    return s.includes(stem + "ing") || s.includes(w + "ed") || s.includes(w + "s") || s.includes(w + "es");
  }

  function turkishKeywords(sense) {
    const stop = new Set(["etmek","olmak","bir","ve","ile","için","olarak","hale","gelmek"]);
    const out = new Set();
    for (const label of sense.tr || []) {
      for (const token of low(label).split(/[^a-zçğıöşü]+/i)) {
        if (token.length < 3 || stop.has(token)) continue;
        out.add(token.length > 5 ? token.slice(0,5) : token);
      }
    }
    return [...out];
  }

  function senseMatchScore(candidate, sense) {
    const tr = low(candidate.tr);
    if (!tr) return 0;
    let score = 0;
    for (const k of turkishKeywords(sense)) if (tr.includes(k)) score += 2;
    return score;
  }

  async function fetchTatoebaCandidates(word) {
    try {
      const params = new URLSearchParams();
      params.set("lang", "eng");
      params.set("q", word.en);
      params.set("word_count", "4-24");
      params.set("trans:lang", "tur");
      params.set("trans:is_unapproved", "no");
      params.set("showtrans", "matching");
      params.set("sort", "random");
      params.set("limit", "50");
      params.set("is_unapproved", "no");
      const res = await fetch(`${TATOEBA_URL}?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) return [];
      const json = await res.json();
      const rows = Array.isArray(json.data) ? json.data : [];
      const out = [];
      for (const x of rows) {
        if (!x?.text || !sentenceContainsWord(x.text, word.en)) continue;
        const trs = flattenTranslations(x.translations);
        for (const tr of trs.length ? trs : [""]) {
          out.push({ id:`t-${x.id}-${out.length}`, en:x.text, tr, source:"Tatoeba", license:x.license || "" });
        }
      }
      return out;
    } catch { return []; }
  }

  async function fetchDictionaryExamples(word) {
    try {
      const res = await fetch(DICTIONARY_URL + encodeURIComponent(word.en), { cache: "force-cache" });
      if (!res.ok) return [];
      const json = await res.json();
      const out = [];
      for (const entry of Array.isArray(json) ? json : []) {
        for (const meaning of entry.meanings || []) {
          const pos = normalizePos(meaning.partOfSpeech || "");
          for (const d of meaning.definitions || []) {
            if (d.example && sentenceContainsWord(d.example, word.en)) {
              out.push({ id:`dict-${out.length}`, en:d.example, tr:"", pos, source:"Free Dictionary API" });
            }
          }
        }
      }
      return out;
    } catch { return []; }
  }

  function guaranteedExample(word, sense, index = 0) {
    // If a hand-checked local example exists, use it immediately. This keeps the
    // learning screen useful even while network sources are still loading.
    const local = Array.isArray(sense?.examples) ? sense.examples : [];
    if (local.length) {
      const pick = local[Math.abs((Date.now() + index) % local.length)];
      return {
        id: `instant-curated-${index}-${Date.now()}`,
        ...pick,
        source: pick.source || "WordRush curated",
        senseId: senseKey(sense)
      };
    }

    // Ultimate offline guarantee: never leave a displayed meaning without a
    // complete English sentence and Turkish meaning note. This is explicitly
    // labelled as a meaning example, not as a corpus quotation.
    const label = senseLabel(sense);
    const pos = normalizePos(sense?.pos || word?.type || "");
    const w = norm(word?.en || "this word");
    const frames = [
      {
        en: `In this use, “${w}” carries the meaning shown above.`,
        tr: `Bu kullanımda “${w}”, “${label}” anlamını taşır.`
      },
      {
        en: `Here, “${w}” is being used with this particular meaning.`,
        tr: `Burada “${w}”, “${label}” anlamında kullanılıyor.`
      },
      {
        en: `This context shows one common sense of the word “${w}”.`,
        tr: `Bu bağlam, “${w}” kelimesinin “${label}” şeklindeki yaygın anlamlarından birini gösterir.`
      }
    ];
    const pick = frames[Math.abs(index) % frames.length];
    return {
      id: `guaranteed-${low(w)}-${senseKey(sense)}-${index}`,
      en: pick.en,
      tr: pick.tr,
      grammar: pos === "verb" ? "Meaning context • verb" : pos === "noun" ? "Meaning context • noun" : pos === "adjective" ? "Meaning context • adjective" : "Meaning context",
      source: "WordRush guaranteed",
      guaranteed: true,
      senseId: senseKey(sense)
    };
  }

  async function getExamples(word, senses) {
    const results = new Array(senses.length).fill(null);
    senses.forEach((sense, i) => {
      const curated = chooseCuratedExample(word, sense);
      if (curated) results[i] = { ...curated, senseId:senseKey(sense) };
    });
    if (results.every(Boolean)) return results;

    const tatoeba = await fetchTatoebaCandidates(word);
    const usedSentenceIds = new Set(results.filter(Boolean).map(x => x.id));
    for (let i = 0; i < senses.length; i++) {
      if (results[i]) continue;
      const ranked = tatoeba
        .filter(x => !usedSentenceIds.has(x.id))
        .map(x => ({ x, score:senseMatchScore(x, senses[i]) }))
        .filter(x => x.score > 0)
        .sort((a,b) => b.score - a.score);
      const pick = ranked[0]?.x;
      if (pick) { results[i] = { ...pick, senseId:senseKey(senses[i]) }; usedSentenceIds.add(pick.id); }
    }

    // Only use dictionary examples when the part of speech maps to exactly one
    // displayed sense; otherwise we would risk showing a sentence for the wrong sense.
    if (results.some(x => !x)) {
      const dict = await fetchDictionaryExamples(word);
      for (let i = 0; i < senses.length; i++) {
        if (results[i]) continue;
        const pos = normalizePos(senses[i].pos);
        const samePosSenseCount = senses.filter(s => normalizePos(s.pos) === pos).length;
        if (samePosSenseCount !== 1) continue;
        const pick = dict.find(x => x.pos === pos && !usedSentenceIds.has(x.id));
        if (pick) {
          results[i] = {
            ...pick,
            tr: `Hedef kullanım: ${senseLabel(senses[i])}.`,
            senseId:senseKey(senses[i])
          };
          usedSentenceIds.add(pick.id);
        }
      }
    }

    // Every visible meaning must have a sentence. Network/corpus examples are
    // preferred, but an offline meaning-safe sentence is guaranteed as a final
    // fallback so the learning screen is never empty.
    for (let i = 0; i < senses.length; i++) {
      if (!results[i]) results[i] = guaranteedExample(word, senses[i], i);
    }

    return results;
  }

  window.WordRushLexicon = {
    getSenses,
    primaryLabelSync,
    pickQuizSense,
    getExamples,
    guaranteedExample,
    senseKey,
    senseLabel,
    normalizePos,
    curatedCount: Object.keys(CURATED).length,
    sources: { freeDict:"FreeDict EN→TR", tatoeba:"Tatoeba", dictionary:"Free Dictionary API" }
  };
})();
