# ARMTD — Claude İnceleme Raporu

6 Aralık 2026 · İncelenen sürüm **0.6.35** (`package.json` ve `game/game.js` → `GAME_VERSION`). Bu sürüm, son commit `b2d6bc1` üzerine **commit'lenmemiş** çalışma ağacıdır. `game/specializations.js`, `game/dps_meter.js`, `game/enemy_art.js`, `game/tower_text.js` ve `tools/check_combat.mjs` henüz Git'te izlenmiyor. İnceleme sırasında oyun kodu ve denge değerleri değiştirilmedi. Deneyler, `tools/balance.mjs` dosyasının depo dışında, geçici klasörde oluşturulmuş bir kopyasıyla yapıldı.

**Kanıt türleri.** *Ölçüldü*: bu inceleme sırasında çalıştırılan komutun çıktısı. *Kod*: kaynak kodun doğrudan okunması ve hesaplanması. *Tasarım yorumu*: oyuncu testiyle doğrulanması gereken görüş. Güven düzeyi Yüksek, Orta veya Düşük olarak verildi.

**Koordinatlar.** `(x,y)` biçiminde, sol üst köşe `(0,0)`. `x` sütun (0–19), `y` satır (0–14). Haritadaki kule yerleşim karesini gösterir.

**Çalıştırılanlar.** `check_syntax` (35 dosya), `check_phase2` (14/14), `check_balance`, `check_combat` ve `audit_cases` hatasız geçti. Kampanya simülasyonundan 80 koşu alındı. Hız, konum ve 21. seviye zamanlaması için 15 deney koşusu yapıldı. Ayrıca geometri ve Endless sayımları ile tarayıcıda JS maliyet ölçümü yapıldı.

**Yapılamayanlar.** Oyunu elle baştan sona oynamadım. Gerçek cihaz FPS'i ve p95 kare süresi ölçülemedi; tarayıcı paneli gizli olduğu için kare hızı yaklaşık 30 Hz'e kısıldı (bkz. 6). Kule karşılaştırma denemeleri (`--tower-trials`) yeniden çalıştırılmadı; bu denemelerin sayıları önceki rapordan alıntıdır. Ses ve müzik yalnızca kod üzerinden değerlendirildi.

---

## En önemli beş bulgu

### 1. Bot ile senin kaçaksız koşun arasındaki farkı, savunma kalitesinden çok botun iki alışkanlığı açıklıyor

**Oyuncuya etkisi.** "Kampanya kazanıldı" sonucu, ne kadar iyi savunulduğunu ölçmüyor. Bot, Core HP bankasıyla kaçakları tolere ederek kazanıyor. Sen ise kaçaksız oynuyorsun. Bu iki sonuç aynı ölçekte değil.

**Kanıt (ölçüldü).**
- *Plan kilidi.* `tools/balance.mjs` → `investAtBreakpoints`, sıradaki plan adımını karşılayamayınca harcamayı durduruyor (`return`). Yıldızsız on seed'in dokuzunda bot 40. dalgada **7.097–8.051 altını harcamadan** bekliyor. O sırada beklenen adım Breaker'ın 20 ve 21 seviyeleri: 17.896 + 35.792 altın. Kaçakların büyük kısmı 41–50. dalgalarda: seed 17'de 70, seed 211'de 77.
- *Peel Core Uplink.* Tek bir seviye 1 Peel yaklaşık her 15 saniyede bir Core Uplink kullanıyor (60 mana, saniyede 4,5 yenilenme, 5 saniyelik atış aralığı). Her kullanım +1 Core ve `8 + 2,2 × dalga` altın kazandırıyor (`game.js` → `resolvePeelUplinkWaveEnd`). Bu, dalga başına yaklaşık +4 Core demek. Yıldız seviyesi 8 koşularında Core 40. dalgada ~40 iken 50. dalgada 84–92'ye çıkıyor. Kampanya boyunca 105. dalgaya kadar her kaçak yalnızca 1 Core götürdüğü için Peel tek başına dalga başına ~4 kaçağı telafi ediyor.
- *21. seviye zamanlaması.* Seed 97'de 21. seviye adımlarını 80. dalgaya kadar ertelemek ilk kaçağı **48 → 86**'ya, toplam kaçağı **103 → 12**'ye düşürdü. Aynı değişiklik seed 17'de koşuyu 73. dalgada bitirdi. Tek bir yatırım zamanlaması sonucu iki yöne de büyük ölçüde değiştiriyor.

**Güven.** Plan kilidi ve Peel hesabı için Yüksek. Bunun "senin oyunun ile bot arasındaki farkın tamamı" olduğu iddiası için Orta, çünkü senin kararlarının kaydı yok.

**En küçük doğrulama deneyi.** Botun plan kilidini kaldır. Örneğin bir sonraki adımın maliyetinin %40'ını ayırıp kalanı en ucuz yükseltmeye harca. Peel'i 60. dalgadan önce satın almayı yasakla. Seed 17, 97 ve 211'de "ilk kaçak dalgası" ile "toplam kaçak" değerlerini mevcut botla karşılaştır.

### 2. Oyun hızı savaşın sonucunu değiştiriyor

**Oyuncuya etkisi.** 3× hızda oynayan oyuncu, 1× hızdakiyle aynı oyunu oynamıyor. Senin elle oynadığın koşu ile 1× hızda çalışan bot karşılaştırılamıyor.

**Kanıt.**
- *Kod.* `game.js` → `loop` her karede sabit 1/60 saniyelik adımları işliyor. Ancak `update(dt)` içinde `sdt = dt * this.gameSpeed`. Yani 3× hızda adım sayısı artmıyor; her adım **0,05 oyun saniyesi** uzunluğunda oluyor. `OYUN_ANALIZI.md` içindeki "3× hız üç kat simülasyon zamanı işler" ifadesi süre açısından doğru. Ama "sabit zaman adımı" iddiası 3× hızda geçerli değil.
- *Ölçüldü.* Aynı bot, aynı satın alma sıklığı (oyun saniyesi başına bir kez) ve aynı seed'lerle denendi. Seed 17: 1× hızda 100. dalga kazanıldı (Core 78). 3× hızda 87. dalgada kaybedildi. Seed 97 ve 211 benzer kaldı. `tools/check_combat.mjs` görüntü ayarlarının sonuca etkisini sınıyor, hızın etkisini sınamıyor.

**Güven.** Sonucun hıza bağlı olduğu konusunda Yüksek; çıktı belirlenimci. Farkın kaynağının hangi alt sistem olduğu konusunda Düşük. Aday sistemler: mermi isabeti, halka genişlemesi, zincir gecikmeleri.

**En küçük doğrulama deneyi.** `check_combat` testine bir kontrol ekle: seed 17, `--until 60`, 1× ve 3×. Sonuç, kaçak sayısı ve RNG durumu birebir eşit olmalı.

### 3. Neo City'nin zorluğu dokuz karelik bir "cep" ve o cebin paylaşımı

**Oyuncuya etkisi.** Haritayı öğrenmek açık ara en değerli beceri. Ama bu becerinin oyuncuya gösterdiği şey "doğru tek kareyi bul" kadar dar.

**Kanıt (ölçüldü, geometri).**
- Rota 32 kare ve 6 düz parçadan oluşuyor. `(15–17, 7–9)` bloğu üç parçayı birden görüyor: x=14 sütunu (aşağı), y=10 satırı ve x=18 sütunu (yukarı).
- Blizzard'ın 267 yasal karesinin 136'sı seviye 1'de yola hiç ulaşamıyor; ortanca kapsama 0 kare. En iyi değerin %75'ine ulaşan yalnızca iki kare var: `(16,8)` 11,17 kare ve `(16,9)` 10,17 kare.
- Archer'da bu sayı 29, Breaker'da 16 kare.
- **Deney (ölçüldü, seed 17/97/211).**

  | Blizzard konumu | Kazanılan | İlk kaçak |
  |---|---|---|
  | `(16,8)` | 2/3 | 40–48 |
  | `(17,8)` | 1/3 | 40–44 |
  | `(3,5)` | 0/3 | 20–30 |
- **Politika karşılaştırması (ölçüldü, 5 seed, yıldızsız).** Aynı alışveriş sırasıyla ortanca konumu seçen bot 16–18. dalgaya, en çok yolu gören konumu seçen bot 30–32. dalgaya ulaştı. Xeno'da aynı karşılaştırma 37–43'e karşı 45–71.

**Güven.** Geometri için Yüksek. Deney yönü için Orta; üç seed az ve zorla yerleştirme diğer kulelerin yerini de kaydırdı.

**En küçük doğrulama deneyi.** Bölüm 5.4'teki tek konum değişikliğini, senin kaydedilmiş koşun üzerinde tekrar oynat.

### 4. Endless, 100. dalgadan sonra dalga başına ×1,42 can artışıyla bir geri sayıma dönüşüyor

**Oyuncuya etkisi.** 125–131. dalgalarda konum, hedefleme ve uzmanlık kararları sonucu değiştirmiyor. Sonucu belirleyen tek şey kampanyadan taşınan Core HP.

**Kanıt.**
- *Kod.* `enterEndlessMode` → `setEndlessScalingEnabled(true)`. Bu ayar `waves.js` → `scaleForWave` içinde can ×1,42^(dalga−100), zırh ve MR ×1,18^(dalga−100), altın ×1,30^(dalga−100) uyguluyor. `wavePlan` Endless'ta her dalgaya bir boss ekliyor.
- *Ölçüldü.* Toplam düşman canı:

  | Dalga | Kampanya kuralı (Xeno/Elixir) | Neo City Endless |
  |---|---:|---:|
  | 105 | 32,8 milyon | 317 milyon |
  | 125 | 66,6 milyon | **751 milyar** (11.300×) |
  | 131 | 75,1 milyon | 4,8 trilyon |
- 105. dalgadan sonraki kaçaklar 5 Core götürüyor. Kulelerin büyümesi ise Sniper Overlevel (~%1 güç artışı, ~150 saniyede bir) ve Peel Linkforge (+%2,8, 100 saniyede bir) ile sınırlı. 125. dalgada dalga başına 44,9 milyon altın düşüyor ama bu altını güce çevirecek bir harcama yeri yok.
- `DENGE_RAPORU.md` içindeki 105/110/145 satırları kampanya kurallarıyla hesaplanmış. Neo City Endless'ını temsil etmiyor.

**Güven.** Yüksek; aritmetik doğrudan koddan geliyor. "Endless böyle mi olmalı" sorusu tasarım kararı. Oyun içi mesaj ("balance may be unfair") bunun bilinçli olabileceğini gösteriyor.

**En küçük doğrulama deneyi.** Aynı kuleler, 50 Core ve 250 Core ile Endless'a girilsin. İkisinin öldüğü dalga arasındaki fark ölçülsün. Bu fark yaklaşık 2–3 dalgaysa, Core bankası da anlamlı bir ödül değildir.

### 5. Savunma formülleri yüzünden zırh kırma ve "Resist Wave" geç oyunda neredeyse etkisiz

**Oyuncuya etkisi.** Breaker'ın görünen kimliği olan "takımın zırhını kırmak" geç oyunda gerçekleşmiyor. Oyuncu Breaker'ı yalnızca ham DPS için alıyor. Dalga etiketi "Armor boost" dediğinde oyuncunun yapması gereken bir şey yok.

**Kanıt (kod ve hesap).**
- `damage.js` → `applyPhysicalDamage` azaltmayı %62'de kesiyor. Bu tavana yaklaşık 13.270 etkin zırhta ulaşılıyor. 99. dalga Tank'ının zırhı 14.147.
- `applyMagicDamage` MR'nin yalnızca %1'ini sayıyor. 99. dalgada MR 1.408 iken büyü hasarı azaltması yalnızca yaklaşık %19.
- Breaker'ın 3.000 zırh kırması müttefiklerin fiziksel hasarını şu kadar artırıyor:

  | Durum | Kazanç |
  |---|---|
  | 99. dalga Tank'ı | **+%5,5** |
  | 50. dalga Tank'ı (1.000 kırma) | +%14 |
  | 10. dalga Runner'ı (zırhı sıfıra indirince) | +%9 |
- Resist Wave'ler (55, 65, 75, 85, 95): Zırh türü dalgalar tavandaki zırhı artırıyor, MR türü dalgalar zaten zayıf olan MR'yi artırıyor. Gerçek etki yalnızca +%6 can.
- `config.js` içindeki `WEALTH_NERF_*` ve `UPGRADE_COST_*` değerleri hiçbir yerde kullanılmıyor.

**Güven.** Yüksek.

**En küçük doğrulama deneyi.** `--tower-trials` ile 79. ve 99. dalgada "Breaker + yardımcı Archer" ile "Archer + Archer" karşılaştırması yap. Yardımcı Archer'ın sildiği can iki kurulumda eşitse zırh kırma etkisizdir.

---

## 1. Oyunu öğrenmek daha iyi oynamayı sağlıyor mu?

**Kısa cevap.** Evet, özellikle konum ve yatırım zamanlaması açısından; ölçüldü. Neo City'de konum seçimi tek başına ulaşılan dalgayı yaklaşık iki katına çıkarıyor (17 → 31). 21. seviye zamanlaması ilk kaçağı 38 dalga öteleyebiliyor. Ancak öğrenmenin üç önemli sınırı var:

- Prestij yetenekleri otomatik tetikleniyor. `towers.js` → `Tower.update` içinde mana dolunca `triggerPrestige` hemen çağrılıyor; oyuncu zamanlayamıyor.
- Endless 105. dalgadan sonra beceriden bağımsız hale geliyor.
- Kaybeden oyuncuya ne değiştirmesi gerektiği gösterilmiyor (aşağıda).

### Dört somut karar

**Erken oyun (1–10. dalgalar, toplam gelir ~5.000 altın).** 150 altınla elde iki seçenek var:

- İkinci Archer: 60 altın. Seviye 1'de altın başına ~0,87 DPS.
- İlk Archer'ı seviye 2'ye çıkarmak: 110 altın.

Ham değer her zaman yeni kuleden yana. Neo City'deki gerçek karar ise **cebi kime vereceğin**. Archer'ın %75 eşiğini geçen 29 karesi var; Blizzard'ın yalnızca 2. Doğru oyuncu Archer'ı `(16,7)` veya `(15,9)` karesine koyup `(16,8)` karesini 10. dalga boss'u gelmeden Blizzard'a ayırıyor.

10. dalga boss'unu Neo City'de durdurmak için ortalama **~703 DPS** gerekiyor (39,9 bin can, 51,6 saniyelik yürüyüş, 15 saniyelik Exposed penceresi dahil). Xeno'da bu değer ~253 DPS.

Dalgayı erken çağırmak 1–9. dalgalarda ucuz bir gelir artışı (×1,1–1,4, 5–10 saniye). Ama yalnızca sahada az düşman varken anlamlı.

**Orta oyun (31–50. dalgalar, 40. dalgaya kadar toplam gelir ~131 bin).** Can/altın oranı 31. dalgada 128, 41'de 214, 51'de 319. Can, gelirden ~2,5 kat hızlı büyüyor. Elde üç seçenek var:

- **Breaker 20+21 (53.688 altın):** Shatter Field 17,4 saniye boyunca menzildeki herkese ×1,45 hasar veriyor; yaklaşık 100 saniyede bir tetikleniyor.
- **Archer 21 (5.368 altın):** 16,2 saniye boyunca bütün Archer'lara ×5,2 saldırı hızı veriyor; yaklaşık 100 saniyede bir. Ortalama etkisi her Archer için ~×1,68.
- **Dört yeni kule, seviye 10'a kadar (~4 × 2.676 altın):** Archer gibi ucuz bir kule için.

En az üç Archer varsa Archer 21 en verimli seçenek. Tek Breaker için 54 bin altın, 40. dalgada toplam gelirin yarısını kilitliyor. Bot verisi tam olarak bunu gösteriyor: bu birikim süresince kaçaklar başlıyor. Bu, gerçek ve öğrenilebilir bir karar.

**Geç oyun (80–100. dalgalar).** 99. dalga: 70 düşman, toplam 27,3 milyon can. Çıkış aralığı en düşük değer olan 0,216 saniyede, her 6 düşmanda bir hızlı çıkış (burst) var. 100. dalga boss'u: 8,65 milyon can, 0,48 kare/saniye hız. Üç yeteneği de aktif:

- Heal: 13 saniyede bir canın %12'sini geri veriyor. Bu tek başına ~80 bin can/saniye fazladan hasar gerektiriyor.
- Neo City'deki 66,7 saniyelik yürüyüşte boss için ortalama ~210 bin DPS gerekiyor.

Bu bölümün kararı "Frostbite ve Shatter Field hangi dalgada hazır olacak?" olmalı. Prestijler otomatik tetiklendiği için oyuncu bunu ancak 21. seviyeyi satın alma anını kaydırarak dolaylı biçimde ayarlayabiliyor. Bu, görünür bir becerinin eksik kaldığı yer.

**Endless.** Tek gerçek karar kampanyada ne kadar Core biriktirildiği. 110. dalgadan sonra kararların etkisi kayboluyor; bkz. bulgu 4.

### Görünüşte seçenek, pratikte tek cevap

- **Special Upgrade kartı.** Üç kart her zaman AD, AS ve MAG. Nadirlikler bağımsız çekiliyor ve çarpanlar birbiriyle çarpılıyor. Bu yüzden çoğu kulede, Magic'in yalnızca yeteneği etkilediği durumlar hariç, "en nadir kartı al" kazanıyor. Bot bu kuralla yıldız seviyesi 8'de 10 koşunun 10'unu kazandı. Güven: Orta.
- **Mage'in seviye 20 kartı (Prestige'e gidiyorsan).** Mage Prestige'den sonra saldırmıyor. Arcstorm aurasının mana çarpanı (8,8) Magic'ten bağımsız. Bu yüzden üç kartın üçü de etkisiz. Güven: Yüksek.
- **Prestij zamanlaması.** Arayüz bir seçim varmış hissi veriyor ama prestij otomatik.

### Kaybeden oyuncu ne öğreniyor?

Yenilgi ekranı yalnızca son darbeyi anlatıyor (`fatalLeak`). Örnek: *"Wave 41 · Runner reached the core with 34% health…"* Inspect görünümü savaş alanını donduruyor. Ama oyuncu şunları göremiyor:

- İlk kaçağın hangi dalgada olduğu.
- Kaçakların hangi dalga aralığında yoğunlaştığı.
- Elinde ne kadar harcanmamış altın olduğu.
- Hangi kulenin boşta kaldığı.

Önerilen kısa yenilgi raporu (oyun içi metin İngilizce):

> First leak: Wave 41 · Runner escaped at 34% health.
> Most leaks: Waves 41–50 (77 of 80).
> You held 7,506 unspent gold at Wave 40.
> Blizzard (16,8) covered 11.2 tiles of path; 3 of your 16 towers never fired in Wave 48.

---

## 2. İlk haritayı gerçekte ne zorlaştırıyor?

### Neo City (ölçüldü)

| Ölçüm | Neo City | Xeno |
|---|---:|---:|
| Yürünen rota / düz parça sayısı | 32 / 6 | 88 / 32 |
| Archer: ortanca / en iyi kapsama (kare) | 4,12 / 13,35 `(16,7)` | 10,79 / 22,98 `(10,6)` |
| Blizzard: ortanca / en iyi kapsama (kare) | **0** / 11,17 `(16,8)` | 5,94 / 14,24 `(7,3)` |
| Blizzard: en iyinin %75'ini geçen kare sayısı | **2** | 31 |
| Bir karenin gördüğü en fazla düz parça | 3 (Mage'de 4) | 14–16 |
| İlk boss için gereken ortalama DPS | ~703 | ~253 |
| Yasal 2×2 Peel yeri | 200 | 27 |

**Blizzard: bir kare kaydırma.**

| Konum | Kapsama (kare) |
|---|---:|
| `(16,8)` | 11,17 |
| `(17,8)` | 6,17 (−%45) |
| `(15,8)` | 7,94 |
| `(16,7)` | 6,51 |
| `(16,9)` | 10,17 |

Extended Reach uzmanlığı (+0,55 menzil) `(16,8)` karesinde kapsamayı yalnızca 11,17 → 11,87'ye çıkarıyor. Blizzard için konum, menzilden çok daha önemli.

**Breaker: daha affedici.**

| Konum | Kapsama (kare) |
|---|---:|
| `(16,8)` | 11,62 |
| `(15,8)` | 11,14 |
| `(17,8)` | 9,37 (−%19) |
| `(16,7)` | 10,62 |

**Komşu desteği.** Bot cebi şöyle dolduruyor: Archer `(16,7)`, Mage `(15,7)`, Blizzard `(16,8)`, Breaker `(15,8)`, Poison `(16,9)`. Peel `(15,5)` 2×2 karesinde. Mage Prestige aurası (menzil + 1,2) ve Peel bağlantıları bu sıkışık yerleşimde kolayca bütün cebe ulaşıyor. Neo City'nin "yerleşim özgürlüğü" sayısal olarak doğru (267 yasal kare). Ama iyi karelerin sayısı az ve cep, sırayla doldurulan bir bulmaca gibi çalışıyor. Bu iyi bir tasarım fırsatı. Oyuncuya yerleşim önizlemesinde "bu kare kaç yol parçası görüyor" bilgisini göstermek öğrenmeyi hızlandırır.

**Zorluğun kaynağı.** Rota kısa olduğu için düşmanların ateş altında kaldığı süre kısa. Yıldızsız bot ilk kaçağı 40–48. dalgalarda veriyor. Bu dalgalar şunların üst üste bindiği yer:

- 30. dalgada başlayan hızlı çıkışlar (burst).
- 35. dalgada gelen Siphoner'lar.
- 40. dalgadan itibaren iki yetenekli boss.
- Düşman sayısı 70 sınırını aştığı için sayının can çarpanına dönüşmesi: 41. dalgada ×1,58, 50. dalgada ×1,88.

Bütün bunlar can/altın oranını 31–51. dalgalar arasında ~2,5 katına çıkarıyor.

### Diğer haritalar (kısa)

- **Xeno.** Uzun rota, hata payı geniş. Aynı "breakpoints" politikası yıldızsız 5/5 kazandı, üçü kaçaksız (ölçüldü). Neo City'de aynı politika 1/5 kazandı.
- **Elixir.** Rota uzunluğu Xeno'yla aynı (88 kare) ama 2×2 yeri 19. Peel'i koymak kendi başına bir karar.
- **Hex Against Four.** 2×2 alanı yok; Peel'siz oynamak bilinçli bir meydan okuma. Bot burada Core bankası olmadan 110/135'te kaldı. Bu sonuç önceki rapordan, yeniden çalıştırılmadı. Bu harita, Core bankası olmadan dengenin nasıl olduğunu gösteren doğal bir test alanı.
- **Data Rush 2099.** 93/115; önceki rapordan, yeniden çalıştırılmadı.

---

## 3. Yedi kulenin gerçek görevi

Sayılar özel kart ve uzmanlık öncesi değerler (ölçüldü). DPS, 50. dalga Tank'ına karşı tek hedef beklenen değerdir (`expectedDamageAgainst × AS`).

| Kule | Toplam maliyet, seviye 5 / 20 | 1.000 altın başına DPS, seviye 5 / 20 |
|---|---|---:|
| Archer | 620 / 13.744 | 223 / 30 |
| Mage | 879 / 19.471 | 242 / 27 |
| Breaker | 2.068 / 45.809 | 203 / 30 |
| Blizzard | 1.810 / 40.085 | 114 / 14 |
| Poison | 2.585 / 57.264 | 50 / 5, zehir hariç |
| Sniper | 15.511 / 343.582 | 107 / 26 |
| Peel | 113.750 / 2.519.610 | — |

| Kule | Gerçek görev | En iyi olduğu durum | Zayıf kaldığı durum | Önemli stat | Uzmanlık tercihi | 20/21 yatırımının karşılığı |
|---|---|---|---|---|---|---|
| **Archer** | Ucuz, yaygın tek hedef DPS'i ve Prestij çarpanı | 3+ Archer; cebin dışındaki 29 iyi kare | Tek başına geç oyun | AS (Prestij ×5,2 ile çarpılıyor) | Pierce: hizalı kalabalık. Focus: boss ve tank | 20→21: +%5 DPS. Asıl değer, bütün Archer'lara ~×1,68 ortalama AS |
| **Mage** | Erken tek hedef, sonra mana destek kulesi | Erken oyun; Prestige sonrası mana desteği | Prestige'den sonra hasar yok | Erken: MAG. Sonra: konum | Relay: aura +1 kare. Flow: aura süresi %15 uzun | 21 hasarı bırakıp aura veriyor: komşuların mana kazancı ×8,8, 21,6 sn / 100 sn. Archer Power Shot'ı ~4 sn yerine ~0,5 sn'de bir |
| **Blizzard** | Diğer kulelere zaman kazandırmak | Cepte `(16,8)` | Ortanca karede yola erişemiyor; yavaşlatmalar üst üste binmiyor (yalnızca en güçlüsü sayılıyor) | Konum, sonra seviye | Rime: vuruş yavaşlatması %35 uzun. Deep: Pulse yavaşlatması %30 uzun. Reach'in getirisi az | Frostbite: 3 sn kök + DOT. Otomatik tetiklendiği için 99. dalgaya ayarlanamıyor |
| **Breaker** | Ham alan DPS'i. Zırh kırma geç oyunda ~%5 | 3 yol parçasının birleştiği cep | Zırh kırma geç oyunda etkisiz (bulgu 5) | AD, AS | Breach %25 daha fazla kırıyor ama tavan yüzünden az değerli; Blast daha iyi | 20+21 = 53,7 bin: Shatter Field ×1,45 herkese, 17,4 sn / 100 sn |
| **Poison** | Uzun ömürlü hedefi öldüren kule | Boss ve Tank; "Pure" modunda zehri yaymak | Hızlı ve az canlı Runner | Atış başına ham hasar | Venom: stack %20 daha fazla. Culture: Surge daha güçlü | Plague Bomb mevcut zehri ×3,6 yapıyor |
| **Sniper** | Haritanın büyük kısmını gören DPS; Prestige sonrası altın makinesi | `(9,7)`: Neo City rotasının 23,5/32 karesi | Erken oyun (1.500 altın) | AD | Growth ve Flow neredeyse eşdeğer; Pin 0,18 sn durdurma | 21 toplam 477.786 altın (70. dalgaya kadarki toplam gelirden fazla). Carepackage 60. dalgada 100 sn'de bir 51.680 altın. Neo City kampanyası için değil, Xeno ve Endless için |
| **Peel** | Core bankası ve gelir. Destek rolü ikinci planda | Kampanya boyunca Core biriktirmek | 11.000 altınlık giriş; seviye 5'e kadar 113.750 | Magic (Uplink ödülü) | Link: buff süresi %25 uzun. Surplus: +2 sıçrama | Linkforge: iki prestij kulesine +1 seviye (+%2,8) |

**Poison'ın gerçek gücü (kod).** Her vuruş, atışın ham hasarının %10'u kadar kalıcı stack ekliyor. Her stack 0,1 saniyede 1 hasar, yani saniyede 10 hasar veriyor. Sonuç olarak **her vuruş, hedefe kendi ham hasarı kadar kalıcı DPS ekliyor.** Seviye 20 Poison'ın atışı ~182 ham hasar ve saniyede ~2 atış yapıyor. 10 saniye sonra o hedefteki zehir ~3.600 DPS'e ulaşıyor ve doğrusal olarak artmaya devam ediyor. Tablodaki 297 DPS bu yüzden yanıltıcı. Boss'un Cleanse yeteneği zehrin %75'ini siliyor.

**Bir kuleyi alternatifiyle değiştirme (ölçüldü).** Blizzard'ı `(16,8)` yerine `(3,5)` karesine koymak, yani cebi Breaker'a vermek, üç seed'de 2/3 kazanmayı 0/3'e indirdi ve ilk kaçağı ~44'ten 20–30'a çekti. Aynı alışveriş ve aynı bütçeyle tek fark kule-kare eşleşmesiydi. Bu, Blizzard'ın görevinin hasar değil zaman olduğunu gösteriyor. Blizzard'ın ham DPS'i Breaker'ın yarısı ama cepte daha değerli.

**Önceki rapordan, yeniden çalıştırılmadı.** 39. dalgada seviye 10 Sniper ile yardımcı Archer 425.219 can sildi. Seviye 10 Blizzard ile yardımcı Archer 196.183 can sildi.

---

## 4. Zorluk eğrisi, ekonomi ve RNG

| Dalga | Toplam can | Altın | Can/altın | Ne değişiyor? |
|---:|---:|---:|---:|---|
| 9 | 39,9 bin | 1.053 | 38 | Son kolay dalga |
| 10 | 42,7 bin (boss 39,9 bin) | 1.116 | 38 | İlk boss: 6+4+5 saniyelik döngü, Exposed +%35 hasar |
| 11 | 74,1 bin | 1.458 | 51 | Rampa 1,72 → 2,02; Tank oranı artıyor |
| 20–21 | 238–280 bin | ~3.700 | 67–74 | Düşman sayısı 70 sınırını aşıyor; fazlası cana dönüşmeye başlıyor |
| 31 | 703 bin | 5.494 | 128 | Hızlı çıkışlar (burst) başladı |
| 41 | 1,55 milyon | 7.223 | 214 | İki yetenekli boss (40), Siphoner (35), fazla düşman çarpanı ×1,58 |
| 51 | 2,92 milyon | 9.162 | 319 | Fazla düşman çarpanı ×1,88; Resist Wave'ler başlıyor |
| 99 | 27,3 milyon | 19.593 | 1.396 | Çıkış aralığı en düşük (0,216 sn), hızlı çıkış 6'da bir |
| 100 | 10,1 milyon (boss 8,65 milyon) | 192.427 | 53 | Üç yetenek; Heal ~80 bin can/sn |
| 125 E | 751 milyar | 44,9 milyon | — | Üstel Endless; her dalgada boss |

**Zorluk sıçramalarının kaynağı.** 31–51. dalgalardaki duvarın kaynağı can artışı ile hızlı çıkışların ve fazla düşman çarpanının birleşimi. Zırh ve direnç geç oyunda tavana dayandığı için belirleyici değil (bulgu 5). Hız 1,3'ten 2,5 kare/saniyeye çıkıyor. Neo City'nin kısa rotasında bu, ateş altında kalma süresini neredeyse yarıya indiriyor.

**Yıldızsız ve yıldız yatırımlı karşılaştırma (ölçüldü, sinerji botu, 10 seed).**

| | Yıldız seviyesi 0 | Yıldız seviyesi 8 |
|---|---|---|
| Kampanya kazanıldı | 3/10 | 10/10 |
| Kaçaksız kazanıldı | 0/10 | 3/10 |
| İlk kaçak (ortanca) | 44 | 88 (7 koşu) |
| 100. dalgada Core (kazananlarda) | 78 / 206 / 226 | 164–290, ortanca 257 |

Yıldızlar en büyük etkiyi orta oyundaki duvarda gösteriyor. Daha iyi kartlar → daha hızlı ekonomi → daha erken Peel → daha erken Core bankası.

**RNG ve stratejiler.** Kartlar istatistik bakımından çeşitlilik sunmuyor; her zaman AD, AS ve MAG. Yalnızca büyüklükleri değişiyor. Bu yüzden RNG yeni bir dizilim açmıyor, mevcut dizilimi hızlandırıyor. Uzmanlıkların çoğu "+0,55 menzil" ile "+%15 mana" arasında küçük farklar. Gerçekten davranış değiştiren uzmanlıklar Archer'ın Pierce ve Focus seçenekleri ile Mage'in Relay seçeneği. Baskın dizilim, ucuz kulelerle cebi doldurmak, Archer Prestige ve Peel'den oluşuyor. Bunu bot politikaları da gösteriyor.

**100. dalga finali.** Boss, 100. dalga bitişinde final ödülü olarak 192 bin altın veriyor. Bu ödül Neo City'de kampanyanın sonu; Xeno'da ise son beş dalgayı finanse ediyor. Önceki raporun bu tespiti doğru.

---

## 5. Simülatörün güvenilirliği

### Güvenilir cevap verdiği sorular

- Harita geometrisi.
- Aynı dalganın bütün haritalarda aynı olduğu. `check_balance` bunu 145. dalgaya kadar doğruluyor.
- Aynı politikayla iki konumu veya iki zamanlamayı göreli olarak karşılaştırmak.
- Seed ile birebir tekrarlanabilirlik.

### Güvenilmez olduğu sorular

- İnsan oyuncunun kazanma oranı.
- Kaçaksız oynanabilirlik. Bot hiç kaçaksızlığı hedeflemiyor ve plan kilidi var.
- 3× hızdaki oyun (bulgu 2).
- Erken dalga çağırma, satış, hedef modu değişikliği ve kartın istatistiğe göre seçilmesi. Bot bunların hiçbirini yapmıyor.

### 5.1 Ölçülen sonuçlar (sürüm 0.6.35, Node v26.14.0, Neo City, sinerji botu, 100. dalgaya kadar)

| Sonuç | Yıldız seviyesi 0 | Yıldız seviyesi 8 |
|---|---|---|
| Kampanyayı bitirme | 3/10 | 10/10 |
| Kaçaksız bitirme | 0/10 | 3/10 (seed 97, 809, 8111) |
| Endless'a taşınan Core (kazananlarda) | 78, 206, 226 | ortanca 257 |

Seed'ler: 17, 41, 97, 211, 503, 809, 1019, 2711, 4093, 8111. Önceki raporun 0.6.35 tablosu (17: 100/44/251/78, 97: 100/48/103/206, 211: 48/40/80/0) **birebir yeniden üretildi.**

### 5.2 Yeniden üretme komutları

Proje kökünden çalıştırılır. Çıktıyı depo dışına yazmak için `--output` ile istediğin bir yol ver.

```powershell
node tools/balance.mjs --maps 1 --seeds 17,41,97,211,503,809,1019,2711,4093,8111 --stars 0,8 --policies synergy --until 100 --output sinerji.json
```

```powershell
node tools/balance.mjs --maps 1,2 --seeds 17,41,97,211,503 --stars 0 --policies breakpoints,coverage,median,archers --output politikalar.json
```

Hız, konum ve 21. seviye deneyleri için `balance.mjs`'nin kopyasına üç kanca eklendi: oyun hızı, zorla kule yeri ve plan dönüşümü. Bu kancalar depoya eklenmedi. Kalıcı bir araç olarak eklenmeleri çalışma listesinde.

### 5.3 Elle yapılan kaçaksız koşuyla botu karşılaştırmak için kaydedilmesi gereken en az veri

1. **Başlık:** Sürüm, harita, seed, yıldız seviyesi, başlangıç altını.
2. **Hız zaman çizelgesi:** `[simTime, speed]`. Hız sonucu etkilediği için zorunlu.
3. **Sıralı oyuncu eylemleri:** `[simTime, wave, eylem, kule kimliği, x, y, parametre]`. Eylemler: kule kurma, seviye yükseltme, satış, hedef modu, uzmanlık seçimi, erken dalga çağırma.
4. **Kart seçimleri:** Teklif edilen üç kart (istatistik ve nadirlik) ve seçilen kart. Tekrar oynatmada kart **zorla uygulanmalı**, çünkü RNG akışı ilk farklı atıştan sonra ayrışır.
5. **Dalga sonu özeti:** Core HP, altın, kaçak sayısı. Bu veri doğrulama için; tekrar oynatma için gerekmiyor.

Bu kayıt bir koşu için birkaç yüz satır tutar. Bu beş madde olmadan, farkın senin kararlarından mı yoksa botun eksik davranışından mı geldiği ayrılamaz.

### 5.4 En küçük karşılaştırma

Senin kaydını tekrar oynatıcıyla iki kez çalıştır: (a) olduğu gibi, (b) yalnızca Blizzard `(16,8)` yerine `(17,8)` karesinde. Ölçülecekler: ilk kaçak dalgası, 41–50 ve 91–100 aralıklarındaki kaçak sayısı, 50. ve 100. dalgada Core HP. İkinci karşılaştırma: Archer'ın 20→21 satın alma anını ±5 dalga kaydır. İki deney de "tek değişken, aynı seed, aynı hız" kuralıyla çalışmalı.

---

## 6. Yoğun savaşta görünürlük ve performans

### Ölçülenler (tarayıcı paneli, `?devtools=1`)

Kurulum: Neo City, sinerji botunun 16 kulesi (seviye 6–21), 125. dalga kampanya kuralı, 3× hız, 1024×768 pencere, canvas 382×748, DPR 1.

| Bileşen | Kare başına maliyet |
|---|---|
| Simülasyon adımı (1×) | 0,06 ms |
| Simülasyon adımı (3×) | 0,08 ms |
| Çizim (`draw`), yalnızca CPU tarafı | 0,30–0,45 ms |
| Canvas çizim çağrısı | 300–620 |
| HUD (`refreshUI`) | ~0,01 ms (Düşük güven: değişiklik imzası nedeniyle yeniden kurulmamış olabilir) |
| Ortalama düşman / mermi | 24–26 / 3–6 |
| `compactCombat` | Açık |

- **Ölçülemeyenler.** Panel gizli olduğu için kare hızı ~30 Hz'e kısıldı. Ölçülen 31 FPS ve 34,7 ms p95 bu kısıtlamanın sonucu, oyunun performansını göstermiyor.
- **Gerçek cihaz FPS'i ve p95.** Bu ölçüm bu oturumda yapılamadı. Mevcut `window.__armtdPerf = true` örnekleyicisiyle, görünür bir pencerede, 125. dalgada en az 20 saniye ölçülmeli.
- **Çizim çağrısı ve FPS ayrı raporlandı.** 600 çizim çağrısı ve 0,45 ms CPU, darboğazın JS değil GPU veya rasterleme tarafında olabileceğini düşündürüyor. Canvas bu ölçümde küçüktü; tam ekranda maliyet artar.

### Okunabilirlik (kod)

- **İyi olanlar.** İlk boss'un evresi boss etiketinde ve dalga panelinde geri sayımla görünüyor. Frostbite, hedefi işaretliyor. Zehir rozeti stack ve etkin DPS'i gösteriyor. DPS ölçer 5 saniyelik pencerede **gerçek** hasarı gösteriyor; bu doğru tercih.
- **Eksikler.**
  - Exposed penceresi ve Cleanse için **ses ipucu yok**. SFX listesi: wave, place, sell, enemyDie, gold, gameOver, prestige, click.
  - Müzik yalnızca Core hasarında geçici ton değiştiriyor, boss dalgasında bas katmanı ekliyor ve 70. dalgadan sonra ritim katmanı açıyor.
  - Oyuncunun kulakla "şimdi odaklan" bilgisini alabileceği tek an boss dalgasının başlangıcı.
  - Önerilen metin: *"Boss exposed: +35% damage for 5s"* ile birlikte kısa bir yükselen ton.
- **Yenilgi sonrası Inspect.** Savaş alanı donuyor ama kaçak geçmişi ve harcanmamış altın görünmüyor (bkz. 1).

---

## 7. Sekizinci bir kule eklemek ne kadar güvenli?

**Varsayımsal kule.** "Tesla": zincirleme fiziksel hasar, Prestige'de komşu kulelere kısa hasar artışı veriyor.

### Dokunulması gereken dosyalar (~10)

1. **`towers.js`:** `TOWER_DEFS` kaydı ve kuleye özel dallar:
   - `applyUpgradeGain` (AD ve Magic çarpanları)
   - `ownDebuffScore`, `purePriority`
   - `shoot` (yön ve görsel), `onHit`
   - `PRESTIGE_DURATION_MULTIPLIERS`, `usesTimedPrestige`, `triggerPrestige`

   Dosyada 53 kuleye özel koşul var.
2. **`specializations.js`:** İki aşamalı uzmanlık seçenekleri.
3. **`game.js` (60 kuleye özel koşul):**
   - Sprite yükleme ve çizim dalları (`drawTowerIcon` civarı, 2690–2810)
   - Prestij bayrakları (`update` içinde 2466–2493)
   - **Yükseltme önizlemesi** (4256–4304): `applyUpgradeGain`'i elle kopyalıyor. Sapma riski en yüksek yer burası.
   - Seçili kule paneli
4. **`dps_meter.js`:** `towerColors`.
5. **`ui.js`:** `markMap` (yedek değer var).
6. **`main.js`:** Codex.
7. **`styles.css`:** Kule teması.
8. **`assets/`:** Sprite.
9. **`tools/balance.mjs`:** Roster ve plan listeleri sabit kodlanmış.
10. **`tools/audit_cases.mjs`.**

### Yeniden kullanılabilen parçalar

- `Tower` istatistik hattı, `buildChoicesForTower` ve `SPECIALIZATIONS` çerçevesi.
- Mermi `payload.onHit` yapısı, efekt havuzları ve uzaysal indeks.
- Otomatik olarak kapsanan araçlar: `balance_geometry` (kapsama ölçümü), `--tower-trials` (4 karşılaşma), katalog ve dükkân.

### Riskli noktalar

- **Prestij davranışı** üç yere dağılmış: `triggerPrestige`, `Game.update` içindeki küresel bayraklar ve `enemies.js` içindeki `anyBreakerPrestigeActive`.
- **Önizleme kopyası.** Önizleme formülü ayrı bir kopya. Yeni kulede çarpanlar unutulursa oyuncuya yanlış sayı gösterilir.
- **Öneri.** Kuleye özel dalları tanım içi kancalara taşı (`def.onHit`, `def.prestige.trigger`, `def.growth`). Önizlemeyi `applyUpgradeGain`'i bir kopya kule üzerinde çalıştırarak üret.

### Gelecekteki kuleler için denge ölçütleri seti

1. 1.000 altın başına DPS; seviye 5, 10 ve 20'de, 50. ve 99. dalga Tank'ına karşı.
2. Neo City ve Xeno'da ortanca ve en iyi kapsama; en iyinin %75'ini geçen kare sayısı.
3. `--tower-trials`: 9, 39 ve 79. dalgalarda yardımcı Archer ile silinen can ve öldürme; harcanan altına bölünmüş olarak.
4. Destek değeri: yardımcı Archer'ın sildiği candaki artış (%) ile yavaşlatma ve kök saniyeleri.
5. 20→21 marjinal değeri: silinen candaki artış bölü ek altın.
6. Yerine koyma testi: Blizzard'ın yerine sinerji planında 10 seed. İlk kaçak ve kaçaksız koşu oranı.
7. 1× ve 3× hızda aynı sonuç (bulgu 2 düzeltildikten sonra).

---

## Önceki raporların iddiaları ve güncel kod

| İddia | Durum |
|---|---|
| DOT ölümü ile kaçışın birbirini dışlaması (`enemies.js` → `update`) | ✓ Düzeltilmiş (`if (this.dead) return`) |
| Cleanse kökü temizlemiyor | ✓ Düzeltilmiş (`rootTime = 0`) |
| Blizzard Frost Pulse'ta Magic çarpanı iki kez uygulanıyor | ✓ Düzeltilmiş (`blizzardPulseMagicDamage` yalnızca `magicPower`) |
| Restart altın bonusunu sıfırlamıyor | ✓ Düzeltilmiş (`restart` → `nextWaveNowGoldBuff`) |
| Sıfır koordinat hatası | ✓ Düzeltilmiş (`mapCoordinate`) |
| "Sabit zamanlı simülasyon, FPS'ten bağımsız" | ◐ FPS'ten bağımsız. **Hızdan bağımsız değil** (bulgu 2) |
| Neo City geometri tablosu (267 / 4,12 / 13,35 / Blizzard ortanca 0, en iyi 11,17) | ✓ Birebir yeniden üretildi |
| 0.6.35 sinerji tablosu (seed 17 / 97 / 211) | ✓ Birebir yeniden üretildi |
| Xeno'da "breakpoints" 5/5 | ✓ Yeniden üretildi (3'ü kaçaksız) |
| 105 / 110 / 145. dalga can tablosu | ◐ Kampanya kuralı. Neo City Endless'ı için geçerli değil (bulgu 4) |
| "Yeni kule otomatik olarak sayısal karşılaştırmaya girer" | ◐ Geometri ve deneme karşılaşmaları evet. Bot rosterları, uzmanlık seçimi (`choices[0]`) ve önizleme formülü elle güncellenmeli |
| Blizzard'ın `behavior: "pulse"` dalı (`towers.js` 1349–1386) | Ölü kod. Blizzard `projectile` davranışı kullanıyor |

---

## Çalışma listesi (önem sırasıyla)

1. **Hızdan bağımsız simülasyon.** 3× hızda kare başına üç adet 1/60 saniyelik adım işle (`loop` / `update`).
   - Başarı ölçütü: seed 17, 97 ve 211'de 60. dalgaya kadar 1× ve 3× hız; Core, kaçak sayısı ve RNG durumu eşit.
2. **Karar kaydı ve tekrar oynatıcı** (bölüm 5.3). Senin kaçaksız koşunu kaydet; bölüm 5.4'teki iki karşılaştırmayı çalıştır.
3. **Yenilgi ve koşu sonu raporu.** İlk kaçak, kaçak aralıkları, harcanmamış altın, boşta kalan kuleler. Örnek metinler bölüm 1'de.
   - Başarı ölçütü: yeni oyuncunun ikinci denemesinde ilk kaçağın ötelenmesi.
4. **Botu oyuncuya yaklaştır.** Plan kilidini kaldır. Sonuçları üç ayrı ölçütle raporla: kampanyayı bitirmek, kaçaksız bitirmek, Endless'a taşınan Core.
   - Başarı ölçütü: yıldızsız ilk kaçak ortancası ≥ 60.
5. **Endless ölçeklemesine karar ver.**
   - Mevcut: can ×1,42, altın ×1,30 / dalga.
   - Öneri, eğer Endless'ın ölçtüğü şey Core bankası olacaksa: can ×1,12, altın ×1,08, ve yeni bir altın harcama yeri.
   - Başarı ölçütü: 50 ve 250 Core ile Endless'a girilen iki koşu arasında ≥ 8 dalga fark.
6. **Zırh kırmayı anlamlı kıl.**
   - Mevcut: sabit miktar (seviye 20'de vuruş başına ~148).
   - Öneri: yüzdesel kırma, vuruş başına %2, en fazla %40.
   - Başarı ölçütü: `--tower-trials` 79. dalgada yardımcı Archer'ın sildiği can, Breaker yanında ≥ %15 artmalı.
   - Resist Wave'leri ya kaldır ya da "uygulanabilir karşı önlem" içeren bir modifikasyona çevir.
7. **Prestij zamanlaması için seçenek.** Mana dolduğunda otomatik kullanmak yerine isteğe bağlı "hazır bekle" modu (`Tower.update` → `triggerPrestige`). Gerekçe: geç oyundaki karar alanı.
8. **Kart çeşitliliği.** Her teklife en az bir davranış değiştiren kart koy, en nadir kartın her zaman kazanmasını kır. Mage'in seviye 20 kartını Prestige yoluna uygun hale getir.
9. **Sekizinci kuleden önce refactor.** Yükseltme önizlemesini `applyUpgradeGain`'den türet. Kuleye özel prestij dallarını tanım kancalarına taşı. Kullanılmayan `WEALTH_NERF_*` / `UPGRADE_COST_*` değerlerini ve ölü `pulse` dalını temizle.
10. **Gerçek cihazda performans ölçümü.** 125. dalga, 3×, tam ekran, 20 saniye, `__armtdPerf`. Ortalama FPS, p95, p99 ve çizim çağrısı ayrı ayrı. Ayrıca commit'lenmemiş 0.6.35 çalışma ağacını commit'le.

---

## Yalnızca bir sonraki geliştirmeyi seçseydim

**Hızdan bağımsız simülasyon.**

Bu inceleme boyunca karşılaştırılmak istenen her şey bu tek düzeltmeye bağlı:

- Senin 3× hızdaki elle koşun ile 1× hızdaki bot.
- Tekrar oynatıcıda yapılacak "tek kare kaydırma" deneyi.
- Gelecekteki kulelerin karşılaştırılması.

Bugün aynı kararlar aynı seed'de yalnızca hız değiştiği için 100. dalgayı kazanmaktan 87. dalgada kaybetmeye dönebiliyor. Bu düzelmeden kaydedilen bir oyuncu verisi tekrar oynatılamaz. Hıza göre değişen bir sonuç, oyuncu için de tutarsız bir zorluk demek.

İş küçük: `loop` her karede `gameSpeed × adım` kadar 1/60 saniyelik adım işlesin, `update` içindeki `dt * gameSpeed` çarpımı kalksın. Doğrulaması da tek bir regresyon testi. Bunun ardından karar kaydı ve tekrar oynatıcı (madde 2), senin "kaçaksız oynanabiliyor" deneyimini ilk kez ölçülebilir bir veriye çevirir.
