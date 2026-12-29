// Public navigation metadata, 2026-12-29 JST. No page bodies or answers.
// Fixed publisher names, origins and selected section paths only. No input
// ever becomes part of a URL. Titles identify publishers, not evidence.
type Candidate = {
  source: string;
  title: string;
  weight: number;
  language: "ja";
  project: string;
};
type Publisher = readonly [name: string, address: string, ...aliases: string[]];

// https://www.e-gov.go.jp/government-directory/ministries-and-agencies.html
const ministries: Publisher[] = [
  ["防災庁", "www.bousai.go.jp/"],
  ["文化庁", "www.bunka.go.jp/"],
  ["消費者庁", "www.caa.go.jp/"],
  ["内閣府", "www.cao.go.jp/"],
  ["内閣官房", "www.cas.go.jp/"],
  ["こども家庭庁", "www.cfa.go.jp/"],
  ["中小企業庁", "www.chusho.meti.go.jp/"],
  ["内閣法制局", "www.clb.go.jp/"],
  ["デジタル庁", "www.digital.go.jp/"],
  ["資源エネルギー庁", "www.enecho.meti.go.jp/"],
  ["環境省", "www.env.go.jp/"],
  ["消防庁", "www.fdma.go.jp/"],
  ["金融庁", "www.fsa.go.jp/"],
  ["日本芸術院", "www.geijutuin.go.jp/"],
  ["国土地理院", "www.gsi.go.jp/"],
  ["日本学士院", "www.japan-acad.go.jp/"],
  ["会計検査院", "www.jbaudit.go.jp/"],
  ["カジノ管理委員会", "www.jcrc.go.jp/"],
  ["水産庁", "www.jfa.maff.go.jp/"],
  ["公正取引委員会", "www.jftc.go.jp/"],
  ["人事院", "www.jinji.go.jp/"],
  ["地震調査研究推進本部", "www.jishin.go.jp/"],
  ["気象庁", "www.jma.go.jp/"],
  ["特許庁", "www.jpo.go.jp/", "JPO"],
  ["海上保安庁", "www.kaiho.mlit.go.jp/"],
  ["首相官邸", "www.kantei.go.jp/"],
  ["検察庁", "www.kensatsu.go.jp/"],
  ["国税不服審判所", "www.kfs.go.jp/"],
  ["宮内庁", "www.kunaicho.go.jp/"],
  ["農林水産省", "www.maff.go.jp/", "農水省", "MAFF"],
  ["経済産業省", "www.meti.go.jp/", "経産省", "METI"],
  ["文部科学省", "www.mext.go.jp/", "文科省", "MEXT"],
  ["スポーツ庁", "www.mext.go.jp/sports/"],
  ["厚生労働省", "www.mhlw.go.jp/", "厚労省", "MHLW"],
  ["中央労働委員会", "www.mhlw.go.jp/churoi/index.html"],
  ["国土交通省", "www.mlit.go.jp/", "国交省", "MLIT"],
  ["海難審判所", "www.mlit.go.jp/jmat/"],
  ["運輸安全委員会", "www.mlit.go.jp/jtsb/"],
  ["観光庁", "www.mlit.go.jp/kankocho/"],
  ["防衛省", "www.mod.go.jp/"],
  ["航空自衛隊", "www.mod.go.jp/asdf/"],
  ["防衛装備庁", "www.mod.go.jp/atla/"],
  ["陸上自衛隊", "www.mod.go.jp/gsdf/"],
  ["海上自衛隊", "www.mod.go.jp/msdf/"],
  ["財務省", "www.mof.go.jp/"],
  ["外務省", "www.mofa.go.jp/mofaj/"],
  ["法務省", "www.moj.go.jp/"],
  ["出入国在留管理庁", "www.moj.go.jp/isa/index.html"],
  ["公安審査委員会", "www.moj.go.jp/kouanshin/kouanshinsa_index.html"],
  ["公安調査庁", "www.moj.go.jp/psia/index.html"],
  ["警察庁", "www.npa.go.jp/"],
  ["国家公安委員会", "www.npsc.go.jp/"],
  ["原子力規制委員会", "www.nsr.go.jp/"],
  ["国税庁", "www.nta.go.jp/"],
  ["個人情報保護委員会", "www.ppc.go.jp/"],
  ["復興庁", "www.reconstruction.go.jp/"],
  ["林野庁", "www.rinya.maff.go.jp/"],
  ["日本学術会議", "www.scj.go.jp/"],
  ["総務省", "www.soumu.go.jp/"],
  ["公害等調整委員会", "www.soumu.go.jp/kouchoi/index.html"],
];

// https://www.e-gov.go.jp/government-directory/IAAs.html
const publicAgencies: Publisher[] = [
  ["国立病院機構", "nho.hosp.go.jp/"],
  ["産業技術総合研究所", "www.aist.go.jp/", "産総研", "AIST"],
  ["農畜産業振興機構", "www.alic.go.jp/"],
  ["日本医療研究開発機構", "www.amed.go.jp/", "AMED"],
  ["国立公文書館", "www.archives.go.jp/"],
  ["国立美術館", "www.artmuseums.go.jp/"],
  ["防災科学技術研究所", "www.bosai.go.jp/", "防災科研"],
  ["大学入試センター", "www.dnc.ac.jp/"],
  ["環境再生保全機構", "www.erca.go.jp/"],
  ["農林水産消費安全技術センター", "www.famic.go.jp/"],
  ["森林研究・整備機構", "www.ffpri.affrc.go.jp/"],
  ["水産研究・教育機構", "www.fra.go.jp/"],
  ["北方領土問題対策協会", "www.hoppou.go.jp/"],
  ["工業所有権情報・研修館", "www.inpit.go.jp/"],
  ["情報処理推進機構", "www.ipa.go.jp/"],
  ["日本原子力研究開発機構", "www.jaea.go.jp/", "JAEA"],
  ["農林漁業信用基金", "www.jaffic.go.jp/"],
  ["海洋研究開発機構", "www.jamstec.go.jp/", "JAMSTEC"],
  ["日本学生支援機構", "www.jasso.go.jp/", "JASSO"],
  ["宇宙航空研究開発機構", "www.jaxa.jp/", "JAXA"],
  ["地域医療機能推進機構", "www.jcho.go.jp/"],
  ["高齢・障害・求職者雇用支援機構", "www.jeed.go.jp/"],
  ["日本貿易振興機構", "www.jetro.go.jp/", "JETRO", "ジェトロ"],
  ["国際協力機構", "www.jica.go.jp/", "JICA"],
  ["労働政策研究・研修機構", "www.jil.go.jp/"],
  ["国際農林水産業研究センター", "www.jircas.affrc.go.jp/"],
  ["海技教育機構", "www.jmets.ac.jp/"],
  ["エネルギー・金属鉱物資源機構", "www.jogmec.go.jp/"],
  ["労働者健康安全機構", "www.johas.go.jp/"],
  ["国際交流基金", "www.jpf.go.jp/"],
  ["日本スポーツ振興センター", "www.jpnsport.go.jp/"],
  ["日本学術振興会", "www.jsps.go.jp/", "JSPS"],
  ["科学技術振興機構", "www.jst.go.jp/"],
  ["国立科学博物館", "www.kahaku.go.jp/"],
  ["建築研究所", "www.kenken.go.jp/"],
  ["国民生活センター", "www.kokusen.go.jp/"],
  ["国立高等専門学校機構", "www.kosen-k.go.jp/"],
  ["航空大学校", "www.kouku-dai.ac.jp/"],
  ["造幣局", "www.mint.go.jp/"],
  ["海上・港湾・航空技術研究所", "www.mpat.go.jp/"],
  ["自動車技術総合機構", "www.naltec.go.jp/", "NALTEC"],
  ["農業・食品産業技術総合研究機構", "www.naro.go.jp/", "農研機構"],
  ["国立がん研究センター", "www.ncc.go.jp/"],
  ["国立成育医療研究センター", "www.ncchd.go.jp/"],
  ["国立長寿医療研究センター", "www.ncgg.go.jp/"],
  ["国立精神・神経医療研究センター", "www.ncnp.go.jp/"],
  ["国立循環器病研究センター", "www.ncvc.go.jp/"],
  ["新エネルギー・産業技術総合開発機構", "www.nedo.go.jp/", "NEDO"],
  ["大学改革支援・学位授与機構", "www.niad.ac.jp/"],
  ["医薬基盤・健康・栄養研究所", "www.nibiohn.go.jp/"],
  ["国立文化財機構", "www.nich.go.jp/"],
  ["情報通信研究機構", "www.nict.go.jp/", "NICT"],
  ["国立環境研究所", "www.nies.go.jp/", "国環研"],
  ["物質・材料研究機構", "www.nims.go.jp/", "物質材料研究機構"],
  ["国立特別支援教育総合研究所", "www.nise.go.jp/"],
  ["製品評価技術基盤機構", "www.nite.go.jp/"],
  ["教職員支援機構", "www.nits.go.jp/"],
  ["国立青少年教育振興機構", "www.niye.go.jp/"],
  ["家畜改良センター", "www.nlbc.go.jp/"],
  ["農業者年金基金", "www.nounen.go.jp/"],
  ["国立重度知的障害者総合施設のぞみの園", "www.nozomi.go.jp/"],
  ["国立印刷局", "www.npb.go.jp/"],
  ["酒類総合研究所", "www.nrib.go.jp/"],
  ["統計センター", "www.nstac.go.jp/"],
  ["日本芸術文化振興会", "www.ntj.jac.go.jp/"],
  ["医薬品医療機器総合機構", "www.pmda.go.jp/"],
  ["土木研究所", "www.pwri.go.jp/"],
  ["量子科学技術研究開発機構", "www.qst.go.jp/"],
  ["経済産業研究所", "www.rieti.go.jp/"],
  ["理化学研究所", "www.riken.jp/", "理研", "RIKEN"],
  ["中小企業基盤整備機構", "www.smrj.go.jp/"],
  ["勤労者退職金共済機構", "www.taisyokukin.go.jp/"],
  ["福祉医療機構", "www.wam.go.jp/"],
  ["郵便貯金簡易生命保険管理・郵便局ネットワーク支援機構", "www.yuchokampo.go.jp/"],
];

// https://www.e-gov.go.jp/government-directory/parliament-and-court.html
const legislature: Publisher[] = [
  ["裁判所", "www.courts.go.jp/"],
  ["裁判官弾劾裁判所", "www.dangai.go.jp/"],
  ["国立国会図書館", "www.ndl.go.jp/", "国会図書館"],
  ["参議院", "www.sangiin.go.jp/"],
  ["衆議院", "www.shugiin.go.jp/"],
  ["裁判官訴追委員会", "www.sotsui.go.jp/"],
];

// https://www.janu.jp/link/
const universities: Publisher[] = [
  ["大阪教育大学", "osaka-kyoiku.ac.jp/"],
  ["愛知教育大学", "www.aichi-edu.ac.jp/"],
  ["秋田大学", "www.akita-u.ac.jp/"],
  ["旭川医科大学", "www.asahikawa-med.ac.jp/"],
  ["千葉大学", "www.chiba-u.ac.jp/"],
  ["愛媛大学", "www.ehime-u.ac.jp/"],
  ["福岡教育大学", "www.fukuoka-edu.ac.jp/"],
  ["福島大学", "www.fukushima-u.ac.jp/"],
  ["東京藝術大学", "www.geidai.ac.jp/", "東京芸術大学"],
  ["岐阜大学", "www.gifu-u.ac.jp/"],
  ["政策研究大学院大学", "www.grips.ac.jp/"],
  ["群馬大学", "www.gunma-u.ac.jp/"],
  ["浜松医科大学", "www.hama-med.ac.jp/"],
  ["弘前大学", "www.hirosaki-u.ac.jp/"],
  ["広島大学", "www.hiroshima-u.ac.jp/"],
  ["一橋大学", "www.hit-u.ac.jp/"],
  ["北海道教育大学", "www.hokkyodai.ac.jp/"],
  ["北海道大学", "www.hokudai.ac.jp/"],
  ["兵庫教育大学", "www.hyogo-u.ac.jp/"],
  ["茨城大学", "www.ibaraki.ac.jp/"],
  ["東京科学大学", "www.isct.ac.jp/"],
  ["岩手大学", "www.iwate-u.ac.jp/"],
  ["北陸先端科学技術大学院大学", "www.jaist.ac.jp/"],
  ["上越教育大学", "www.juen.ac.jp/"],
  ["香川大学", "www.kagawa-u.ac.jp/"],
  ["鹿児島大学", "www.kagoshima-u.ac.jp/"],
  ["東京海洋大学", "www.kaiyodai.ac.jp/"],
  ["金沢大学", "www.kanazawa-u.ac.jp/"],
  ["高エネルギー加速器研究機構", "www.kek.jp/"],
  ["京都工芸繊維大学", "www.kit.ac.jp/"],
  ["北見工業大学", "www.kitami-it.ac.jp/"],
  ["神戸大学", "www.kobe-u.ac.jp/"],
  ["高知大学", "www.kochi-u.ac.jp/"],
  ["熊本大学", "www.kumamoto-u.ac.jp/"],
  ["京都教育大学", "www.kyokyo-u.ac.jp/"],
  ["京都大学", "www.kyoto-u.ac.jp/"],
  ["九州大学", "www.kyushu-u.ac.jp/"],
  ["九州工業大学", "www.kyutech.ac.jp/"],
  ["三重大学", "www.mie-u.ac.jp/"],
  ["宮城教育大学", "www.miyakyo-u.ac.jp/"],
  ["宮崎大学", "www.miyazaki-u.ac.jp/"],
  ["室蘭工業大学", "www.muroran-it.ac.jp/"],
  ["長岡技術科学大学", "www.nagaokaut.ac.jp/"],
  ["長崎大学", "www.nagasaki-u.ac.jp/"],
  ["名古屋大学", "www.nagoya-u.ac.jp/"],
  ["奈良先端科学技術大学院大学", "www.naist.jp/"],
  ["奈良教育大学", "www.nara-edu.ac.jp/"],
  ["奈良女子大学", "www.nara-wu.ac.jp/"],
  ["鳴門教育大学", "www.naruto-u.ac.jp/"],
  ["鹿屋体育大学", "www.nifs-k.ac.jp/"],
  ["人間文化研究機構", "www.nihu.jp/"],
  ["新潟大学", "www.niigata-u.ac.jp/"],
  ["自然科学研究機構", "www.nins.jp/"],
  ["名古屋工業大学", "www.nitech.ac.jp/"],
  ["帯広畜産大学", "www.obihiro.ac.jp/"],
  ["お茶の水女子大学", "www.ocha.ac.jp/"],
  ["大分大学", "www.oita-u.ac.jp/"],
  ["岡山大学", "www.okayama-u.ac.jp/"],
  ["大阪大学", "www.osaka-u.ac.jp/"],
  ["小樽商科大学", "www.otaru-uc.ac.jp/"],
  ["情報・システム研究機構", "www.rois.ac.jp/"],
  ["佐賀大学", "www.saga-u.ac.jp/"],
  ["埼玉大学", "www.saitama-u.ac.jp/"],
  ["滋賀医科大学", "www.shiga-med.ac.jp/"],
  ["滋賀大学", "www.shiga-u.ac.jp/"],
  ["島根大学", "www.shimane-u.ac.jp/"],
  ["信州大学", "www.shinshu-u.ac.jp/"],
  ["静岡大学", "www.shizuoka.ac.jp/"],
  ["総合研究大学院大学", "www.soken.ac.jp/"],
  ["東北大学", "www.tohoku.ac.jp/"],
  ["徳島大学", "www.tokushima-u.ac.jp/"],
  ["鳥取大学", "www.tottori-u.ac.jp/"],
  ["筑波技術大学", "www.tsukuba-tech.ac.jp/"],
  ["筑波大学", "www.tsukuba.ac.jp/"],
  ["東京農工大学", "www.tuat.ac.jp/"],
  ["東京外国語大学", "www.tufs.ac.jp/"],
  ["豊橋技術科学大学", "www.tut.ac.jp/"],
  ["福井大学", "www.u-fukui.ac.jp/"],
  ["東京学芸大学", "www.u-gakugei.ac.jp/"],
  ["琉球大学", "www.u-ryukyu.ac.jp/"],
  ["東京大学", "www.u-tokyo.ac.jp/"],
  ["富山大学", "www.u-toyama.ac.jp/"],
  ["電気通信大学", "www.uec.ac.jp/"],
  ["宇都宮大学", "www.utsunomiya-u.ac.jp/"],
  ["和歌山大学", "www.wakayama-u.ac.jp/"],
  ["山形大学", "www.yamagata-u.ac.jp/"],
  ["山口大学", "www.yamaguchi-u.ac.jp/"],
  ["山梨大学", "www.yamanashi.ac.jp/"],
  ["横浜国立大学", "www.ynu.ac.jp/"],
];

// https://www.e-gov.go.jp/government-directory/local-governments.html
const municipalities: Publisher[] = [
  ["兵庫県", "web.pref.hyogo.lg.jp/"],
  ["秋田市", "www.city.akita.lg.jp/"],
  ["青森市", "www.city.aomori.aomori.jp/"],
  ["千葉市", "www.city.chiba.jp/"],
  ["福井市", "www.city.fukui.lg.jp/"],
  ["福岡市", "www.city.fukuoka.lg.jp/"],
  ["福島市", "www.city.fukushima.fukushima.jp/"],
  ["岐阜市", "www.city.gifu.lg.jp/"],
  ["浜松市", "www.city.hamamatsu.shizuoka.jp/"],
  ["広島市", "www.city.hiroshima.lg.jp/"],
  ["鹿児島市", "www.city.kagoshima.lg.jp/"],
  ["川崎市", "www.city.kawasaki.jp/"],
  ["北九州市", "www.city.kitakyushu.lg.jp/"],
  ["神戸市", "www.city.kobe.lg.jp/"],
  ["高知市", "www.city.kochi.kochi.jp/"],
  ["甲府市", "www.city.kofu.yamanashi.jp/"],
  ["熊本市", "www.city.kumamoto.jp/"],
  ["京都市", "www.city.kyoto.lg.jp/"],
  ["前橋市", "www.city.maebashi.gunma.jp/"],
  ["松江市", "www.city.matsue.lg.jp/"],
  ["松山市", "www.city.matsuyama.ehime.jp/"],
  ["水戸市", "www.city.mito.lg.jp/"],
  ["宮崎市", "www.city.miyazaki.miyazaki.jp/"],
  ["盛岡市", "www.city.morioka.iwate.jp/"],
  ["長野市", "www.city.nagano.nagano.jp/"],
  ["長崎市", "www.city.nagasaki.lg.jp/"],
  ["名古屋市", "www.city.nagoya.jp/"],
  ["那覇市", "www.city.naha.okinawa.jp/"],
  ["奈良市", "www.city.nara.lg.jp/"],
  ["新潟市", "www.city.niigata.lg.jp/"],
  ["大分市", "www.city.oita.oita.jp/"],
  ["岡山市", "www.city.okayama.jp/"],
  ["大阪市", "www.city.osaka.lg.jp/"],
  ["大津市", "www.city.otsu.lg.jp/"],
  ["佐賀市", "www.city.saga.lg.jp/"],
  ["相模原市", "www.city.sagamihara.kanagawa.jp/"],
  ["さいたま市", "www.city.saitama.jp/"],
  ["堺市", "www.city.sakai.lg.jp/"],
  ["札幌市", "www.city.sapporo.jp/"],
  ["仙台市", "www.city.sendai.jp/"],
  ["静岡市", "www.city.shizuoka.jp/"],
  ["高松市", "www.city.takamatsu.kagawa.jp/"],
  ["徳島市", "www.city.tokushima.tokushima.jp/"],
  ["鳥取市", "www.city.tottori.lg.jp/"],
  ["富山市", "www.city.toyama.toyama.jp/"],
  ["宇都宮市", "www.city.utsunomiya.tochigi.jp/"],
  ["和歌山市", "www.city.wakayama.wakayama.jp/"],
  ["山形市", "www.city.yamagata-yamagata.lg.jp/"],
  ["山口市", "www.city.yamaguchi.lg.jp/"],
  ["横浜市", "www.city.yokohama.lg.jp/"],
  ["津市", "www.info.city.tsu.mie.jp/"],
  ["東京都", "www.metro.tokyo.lg.jp/"],
  ["愛知県", "www.pref.aichi.jp/"],
  ["秋田県", "www.pref.akita.lg.jp/"],
  ["青森県", "www.pref.aomori.lg.jp/"],
  ["千葉県", "www.pref.chiba.lg.jp/"],
  ["愛媛県", "www.pref.ehime.jp/"],
  ["福井県", "www.pref.fukui.lg.jp/"],
  ["福岡県", "www.pref.fukuoka.lg.jp/"],
  ["福島県", "www.pref.fukushima.lg.jp/"],
  ["岐阜県", "www.pref.gifu.lg.jp/"],
  ["群馬県", "www.pref.gunma.jp/"],
  ["広島県", "www.pref.hiroshima.lg.jp/"],
  ["北海道", "www.pref.hokkaido.lg.jp/"],
  ["茨城県", "www.pref.ibaraki.jp/"],
  ["石川県", "www.pref.ishikawa.lg.jp/"],
  ["岩手県", "www.pref.iwate.jp/"],
  ["香川県", "www.pref.kagawa.lg.jp/"],
  ["鹿児島県", "www.pref.kagoshima.jp/"],
  ["神奈川県", "www.pref.kanagawa.jp/"],
  ["高知県", "www.pref.kochi.lg.jp/"],
  ["熊本県", "www.pref.kumamoto.jp/"],
  ["京都府", "www.pref.kyoto.jp/"],
  ["三重県", "www.pref.mie.lg.jp/"],
  ["宮城県", "www.pref.miyagi.jp/"],
  ["宮崎県", "www.pref.miyazaki.lg.jp/"],
  ["長野県", "www.pref.nagano.lg.jp/"],
  ["長崎県", "www.pref.nagasaki.jp/"],
  ["奈良県", "www.pref.nara.jp/"],
  ["新潟県", "www.pref.niigata.lg.jp/"],
  ["大分県", "www.pref.oita.jp/"],
  ["岡山県", "www.pref.okayama.jp/"],
  ["沖縄県", "www.pref.okinawa.jp/"],
  ["大阪府", "www.pref.osaka.lg.jp/"],
  ["佐賀県", "www.pref.saga.lg.jp/"],
  ["埼玉県", "www.pref.saitama.lg.jp/"],
  ["滋賀県", "www.pref.shiga.lg.jp/"],
  ["島根県", "www.pref.shimane.lg.jp/"],
  ["静岡県", "www.pref.shizuoka.jp/"],
  ["栃木県", "www.pref.tochigi.lg.jp/"],
  ["徳島県", "www.pref.tokushima.lg.jp/"],
  ["鳥取県", "www.pref.tottori.lg.jp/"],
  ["富山県", "www.pref.toyama.jp/"],
  ["和歌山県", "www.pref.wakayama.lg.jp/"],
  ["山形県", "www.pref.yamagata.jp/"],
  ["山口県", "www.pref.yamaguchi.lg.jp/"],
  ["山梨県", "www.pref.yamanashi.jp/"],
  ["金沢市", "www4.city.kanazawa.lg.jp/"],
];

// Named institutions and portals. Each record's URL is its source.
const portals: Publisher[] = [
  ["日本銀行", "www.boj.or.jp/", "日銀", "bank of japan"],
  ["e-Gov", "www.e-gov.go.jp/", "eGov", "イーガブ"],
  ["政府統計の総合窓口", "www.e-stat.go.jp/", "e-Stat", "eStat", "政府統計ポータル"],
  ["日本銀行金融研究所", "www.imes.boj.or.jp/"],
  ["国立社会保障・人口問題研究所", "www.ipss.go.jp/", "社人研"],
  ["国立大学協会", "www.janu.jp/"],
  ["国立天文台", "www.nao.ac.jp/", "NAOJ"],
  ["日本年金機構", "www.nenkin.go.jp/", "年金機構"],
  ["国立情報学研究所", "www.nii.ac.jp/"],
  ["総務省統計局", "www.stat.go.jp/", "統計局"],
];


// These dataset and service links were checked against the publisher pages.
// Require a distinctive service name, or an organisation AND a section cue.
type Service = readonly [title: string, address: string, subject: RegExp, section?: RegExp];
const bank = /日銀|日本銀行|\bbank of japan\b/;
const weather = /気象庁|\bjma\b/;
const egov = /\be[ -]?gov\b|イーガブ/;
const estat = /\be[ -]?stat\b|政府統計/;
const library = /国会図書館|\bndl[ -]?(?:search\b|サーチ)/;
const services: Service[] = [
  // Official statistical releases, documented at https://www.stat.go.jp/data/
  ["統計データ（総務省統計局）", "www.stat.go.jp/data/", /統計局/, /統計データ|調査一覧/],
  ["経済センサス（総務省統計局）", "www.stat.go.jp/data/e-census/", /経済センサス/],
  ["人口推計（総務省統計局）", "www.stat.go.jp/data/jinsui/", /(?<!将来)(?:人口推計|推計人口)/],
  ["労働力調査（総務省統計局）", "www.stat.go.jp/data/roudou/", /労働力調査|完全失業率/],
  ["家計調査（総務省統計局）", "www.stat.go.jp/data/kakei/", /家計調査/],
  ["消費者物価指数（総務省統計局）", "www.stat.go.jp/data/cpi/", /消費者物価指数|(?:日本|全国|総務省|統計局).{0,8}\bcpi\b/],
  ["日本統計年鑑（総務省統計局）", "www.stat.go.jp/data/nenkan/index1.html", /日本統計年鑑/],
  ["世界の統計（総務省統計局）", "www.stat.go.jp/data/sekai/index.html", /世界の統計/, /統計局|総務省/],
  ["国勢調査 2025（総務省統計局）", "www.stat.go.jp/data/kokusei/2025/", /国勢調査/, /2025|令和7年/],
  ["国勢調査 2020（総務省統計局）", "www.stat.go.jp/data/kokusei/2020/", /国勢調査/, /2020|令和2年/],
  ["統計調査一覧（総務省統計局）", "www.stat.go.jp/data/", /国勢調査/],
  ["統計（日本銀行）", "www.boj.or.jp/statistics/", bank, /(?<!時系列)統計|資金循環|物価指数/],
  ["時系列統計（日本銀行）", "www.stat-search.boj.or.jp/", bank, /時系列/],
  ["金融政策（日本銀行）", "www.boj.or.jp/mopo/", bank, /金融政策|政策金利/],
  ["外国為替市況（日本銀行）", "www.boj.or.jp/statistics/market/forex/fxdaily/", bank, /為替|ドル円|円相場/],
  ["GDP統計（内閣府）", "www.esri.cao.go.jp/jp/sna/menu.html", /国民経済計算|\bgdp\b|国内総生産/, /内閣府|日本|国民経済計算/],
  ["貿易統計（財務省）", "www.customs.go.jp/toukei/info/", /貿易統計/],
  ["人口動態調査（厚生労働省）", "www.mhlw.go.jp/toukei/list/81-1.html", /人口動態(?:調査|統計)|合計特殊出生率/],
  ["毎月勤労統計調査（厚生労働省）", "www.mhlw.go.jp/toukei/list/30-1.html", /毎月勤労統計/],
  ["将来推計人口（国立社会保障・人口問題研究所）", "www.ipss.go.jp/pp-zenkoku/j/zenkoku2023/pp_zenkoku2023.asp", /将来推計人口|将来人口推計/],
  // E-government services and technical references
  ["API（e-Stat）", "www.e-stat.go.jp/api/", estat, /\bapi\b(?!\s*(?:3\.0|仕様))|自動取得/],
  ["API 3.0 仕様（e-Stat）", "www.e-stat.go.jp/api/api-info/e-stat-manual3-0", estat, /\bapi\b\s*(?:3\.0|仕様)|\bgetstats(?:list|data)\b/],
  ["地理情報（e-Stat）", "www.e-stat.go.jp/gis", estat, /\bgis\b|地理情報/],
  ["統計データ検索（e-Stat）", "www.e-stat.go.jp/stat-search", estat, /統計検索|統計データ検索|統計データを探す/],
  ["法令検索（e-Gov）", "laws.e-gov.go.jp/", /法令検索|(?:\be[ -]?gov|イーガブ).{0,5}(?:法律|法令|条文)|法令.{0,5}\be[ -]?gov\b/],
  ["法令API（e-Gov）", "laws.e-gov.go.jp/api/2/swagger-ui/index.html", /法令/, /法令\s*api\b/],
  ["APIカタログ（e-Gov）", "api-catalog.e-gov.go.jp/", /行政api\b|\be[ -]?gov\b\s*apiカタログ/],
  ["データポータル（e-Gov）", "data.e-gov.go.jp/", /政府データポータル|\be[ -]?gov\b\s*データポータル|データカタログサイト/],
  ["電子申請（e-Gov）", "shinsei.e-gov.go.jp/", egov, /電子申請/],
  ["パブリックコメント（e-Gov）", "public-comment.e-gov.go.jp/", /パブリックコメント|意見公募手続/],
  ["オープンデータ（デジタル庁）", "www.digital.go.jp/resources/open_data", /デジタル庁/, /オープンデータ/],
  ["マイナンバー（デジタル庁）", "www.digital.go.jp/policies/mynumber", /マイナンバー/],
  ["官報", "www.kanpo.go.jp/", /官報/, /電子|公式|検索|閲覧|発行|^官報$/],
  ["裁判例検索（裁判所）", "www.courts.go.jp/hanrei/search1/index.html", /裁判例検索|判例検索/],
  ["e-Tax（国税庁）", "www.e-tax.nta.go.jp/", /\be-tax\b|イータックス|国税電子申告/],
  ["タックスアンサー（国税庁）", "www.nta.go.jp/taxes/shiraberu/taxanswer/index2.htm", /タックスアンサー/],
  ["ねんきんネット（日本年金機構）", "www.nenkin.go.jp/n_net/", /ねんきんネット/],
  ["ハローワーク", "www.hellowork.mhlw.go.jp/", /ハローワーク/],
  // Research and documentation
  ["国立国会図書館サーチ", "ndlsearch.ndl.go.jp/", /国会図書館サーチ|\bndl[ -]?(?:search\b|サーチ)/],
  ["API（国立国会図書館サーチ）", "ndlsearch.ndl.go.jp/help/api", library, /\bapi\b/],
  ["デジタルコレクション（国立国会図書館）", "dl.ndl.go.jp/", /国会図書館.{0,6}デジタル|国会図書館デジコレ|国デコ/],
  ["レファレンス協同データベース（国立国会図書館）", "crd.ndl.go.jp/", /レファレンス協同データベース|レファ協/],
  ["国会会議録検索", "kokkai.ndl.go.jp/", /国会会議録|国会議事録/],
  ["検索API（国会会議録）", "kokkai.ndl.go.jp/api.html", /国会会議録|国会議事録/, /\bapi\b/],
  ["ジャパンサーチ", "jpsearch.go.jp/", /ジャパンサーチ|\bjapan search\b/],
  ["CiNii Research（国立情報学研究所）", "cir.nii.ac.jp/", /\bcinii\b|サイニィ/],
  ["KAKEN（科研費データベース）", "kaken.nii.ac.jp/", /科研費.{0,6}(?:検索|データベース|課題)|\bkaken\b/],
  ["J-STAGE", "www.jstage.jst.go.jp/", /\bj-?stage\b/],
  ["J-PlatPat（特許情報プラットフォーム）", "www.j-platpat.inpit.go.jp/", /\bj-?platpat\b|特許情報プラットフォーム/],
  ["情報処理技術者試験（IPA）", "www.ipa.go.jp/shiken/", /情報処理技術者試験|\bipa\b.{0,12}試験/],
  ["試験の過去問題（IPA）", "www.ipa.go.jp/shiken/mondai-kaiotu/", /技術者試験|\bipa\b|itパスポート/, /過去問/],
  ["基本情報技術者試験（IPA）", "www.ipa.go.jp/shiken/kubun/fe.html", /基本情報技術者/],
  ["応用情報技術者試験（IPA）", "www.ipa.go.jp/shiken/kubun/ap.html", /応用情報技術者/],
  ["ITパスポート試験（IPA）", "www.ipa.go.jp/shiken/kubun/ip.html", /\bitパスポート/],
  // Geoscience and observation data
  ["地理院地図（国土地理院）", "maps.gsi.go.jp/", /地理院地図|\bgsi maps\b/],
  ["地理院タイル（国土地理院）", "maps.gsi.go.jp/development/ichiran.html", /地理院.{0,6}タイル/],
  ["ハザードマップポータルサイト", "disaportal.gsi.go.jp/", /重ねるハザードマップ|ハザードマップポータル/],
  ["天気予報（気象庁）", "www.jma.go.jp/bosai/forecast/", weather, /天気予報|週間天気/],
  ["アメダス（気象庁）", "www.jma.go.jp/bosai/amedas/", /アメダス|\bamedas\b/],
  ["過去の気象データ（気象庁）", "www.data.jma.go.jp/stats/etrn/", /過去の(?:天気|気象データ)|気象庁.{0,8}観測データ/],
  ["気象データの取得（気象庁）", "www.data.jma.go.jp/risk/obsdl/", /気象データ|アメダス/, /ダウンロード|データの取得|\bcsv\b/],
  ["震度データベース（気象庁）", "www.data.jma.go.jp/eqdb/data/shindo/", /震度データベース/],
  ["台風情報（気象庁）", "www.jma.go.jp/bosai/typhoon/", weather, /^(?!.*(?:統計|過去|資料)).*台風/],
  ["過去の台風資料（気象庁）", "www.data.jma.go.jp/typhoon/", /過去.{0,6}台風|台風.{0,6}(?:資料|統計)/],
  ["日本の年平均気温（気象庁）", "www.data.jma.go.jp/cpdinfo/temp/an_jpn.html", /日本の年平均気温/],
  ["暦計算室（国立天文台）", "eco.mtk.nao.ac.jp/koyomi/", /暦計算室|国立天文台.{0,8}(?:暦|日の出|日の入)/],
];

const names = [ministries, publicAgencies, legislature, universities, portals, municipalities]
  .flatMap(group => group.flatMap(([title, address, ...aliases]) => [title, ...aliases].map(name => ({
    title, address, key: name.normalize("NFKC").toLowerCase(), local: group === municipalities,
  }))))
  .sort((a, b) => b.key.length - a.key.length);
const foreign = /米国|アメリカ|中国|台湾|韓国|イギリス|英国|カナダ|ドイツ|フランス|欧州|インド|豪州|オーストラリア|ロシア|ブラジル|海外|外国の|\b(?:us|usa|uk|eu|china|korea)\b/;
const navigation = /公式|ホームページ|ウェブサイト|webサイト|ポータル|^サイト$|\b(?:url|official|homepage|website)\b/;
const civic = /[都道府県]庁|市役所|市政|[都道府県]政|自治体|行政|広報|条例|オープンデータ/;

// Use a longer institution's name once. For instance 北海道大学 is not a
// request for the prefecture. Latin abbreviations must be complete words.
function mentions(text: string, key: string): number {
  const start = text.indexOf(key);
  if (start < 0) return -1;
  const before = text.slice(0, start);
  const after = text.slice(start + key.length);
  if (/^[a-z]/.test(key)) {
    if (/[a-z0-9_]$/.test(before) || /^[a-z0-9_]/.test(after)) return -1;
  } else if (/\p{Script=Han}$/u.test(before) &&
      !/(?:日本|国立|法人|公式|政府)$/.test(before)) return -1;
  if (key.endsWith("大学") && after.startsWith("校")) return -1;
  return start;
}

/** Static discovery candidates only. Fetch and verify before citing. */
export function jaAuthorities(query: string): Candidate[] {
  if (typeof query !== "string" || !query || query.length > 240) return [];
  const text = query.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ").replace(/[‐‑−]/g, "-");
  if (!text || /(?:https?:\/\/|\bsite:|@)/.test(text)) return [];
  // Generic survey and ministry names have equivalents abroad.
  if (foreign.test(text) && !/(?:日本|国内|わが国|我が国|\bjapan\b)/.test(text)) return [];

  const hits = new Map<string, Candidate>();
  function add(title: string, address: string, weight: number) {
    if ((hits.get(address)?.weight ?? 0) >= weight) return;
    hits.set(address, {
      source: "https://" + address, title, weight, language: "ja", project: address.split("/")[0],
    });
  }
  for (const [title, address, subject, section] of services) {
    if (subject.test(text) && (!section || section.test(text))) add(title, address, section ? 0.98 : 0.86);
  }

  const covered: [number, number][] = [];
  for (const { title, address, key, local } of names) {
    const start = mentions(text, key);
    if (start < 0 || covered.some(([a, b]) => a <= start && start < b)) continue;
    const end = start + key.length;
    covered.push([start, end]);
    const rest = (text.slice(0, start) + " " + text.slice(end)).trim();
    const official = navigation.test(rest) || (local && civic.test(text));
    if (local && (!official || /^(?:立|大学|教育大学)/.test(text.slice(end)))) continue;
    const bare = !rest || /^(?:国立大学法人|独立行政法人|国立研究開発法人|日本の?)$/.test(rest);
    if (!bare && !official && !/[\p{Script=Han}ぁ-んァ-ヶ]/u.test(rest)) continue;
    add(title, address, bare ? 0.96 : official ? 0.89 : 0.40);
  }
  return [...hits.values()].sort((a, b) => b.weight - a.weight).slice(0, 3);
}
