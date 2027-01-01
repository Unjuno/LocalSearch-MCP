// Original bilingual concept vocabulary, independent of any indexed corpus.
// Keep IDs unique and permanent. Rebuild semantic postings after vocabulary
// changes. Each row defines aliases, with longest-match tokenization.
// These features have finite coverage and do not perform sense disambiguation.
const glossary = `
# Visiting, booking and access
c0002|reservation|reserve|reserved|booking|booked|prebook|予約|事前申込|取り置き
c0003|application form|申請書|申込書|申し込み用紙
c0004|apply|applying|applied|application process|申請|申込|申し込|申込み
c0005|registration|register|registered|sign up|enrolment|enrollment|登録|入会|入学手続
c0006|membership|member|会員|会籍|メンバー
c0007|visitor|guest|来訪者|来場者|来館者|訪問者|観覧者|利用客
c0008|admission|entrance fee|admission fee|entry fee|入場|入館|拝観料|観覧料
c0009|price|cost|charge|fee|pricing|料金|費用|価格|値段|金額|代金
c0010|free|free of charge|no charge|free entry|free admission|complimentary|無料|無償|費用不要|料金不要|お金がかからない
c0011|discount|reduced price|割引|値引|割り引|割安
c0012|ticket|pass ticket|チケット|切符|入場券|乗車券|整理券
c0013|payment|pay|paid|paying|支払|支払い|決済|納付
c0014|cash|現金
c0015|credit card|クレジットカード|クレジット決済
c0016|refund|reimbursement|refunded|払い戻|返金|払戻
c0017|cancellation|cancel|cancelled|canceled|canceling|cancelling|キャンセル|取消|取り消|解約
c0018|deadline|due date|cutoff date|締切|締め切|期限|期日
c0019|opening time|opening hours|business hours|hours of operation|open hours|hours open|visiting hours|営業時間|開館時間|利用時間|開園時間|開場時間|開店時間|何時から
c0020|closure|closed|closing time|closed days|休館|休業|定休|閉館|閉店|閉園|休園|臨時休業|何時まで
c0021|capacity|maximum occupancy|seating limit|定員|収容人数|人数制限|収容数|何人まで
c0022|eligibility|eligible|qualify|qualification|対象者|参加資格|応募資格|利用資格|資格要件
c0023|requirement|required|require|mandatory|necessary|必須|必要|要件|義務
c0024|prohibition|prohibited|forbidden|not allowed|banned|禁止|禁じ|不可
c0025|permission|permit|allowed|authorized|authorised|許可|認可
c0026|identity verification|identification|proof of identity|本人確認|身分証|身元確認
c0027|opening day|opening date|開業日|開館日|開園日
c0028|appointment|面談予約|診療予約|アポイント
c0029|waiting list|waitlist|キャンセル待ち|順番待ち
c0030|wait time|waiting time|待ち時間|待機時間
c0031|duration|how long|所要時間|かかる時間|何分間|何時間
c0032|schedule|timetable|calendar|scheduling|開催日程|時刻表|日程|予定表|スケジュール
c0033|extension|extend|extended|延長|延長手続
c0034|renewal|renew|renewing|renewed|更新手続|継続手続
c0035|postponement|postponed|deferred|延期|繰り延べ
c0036|weekend|週末|土日
c0037|weekday|working day|business day|平日|営業日
c0038|holiday|public holiday|休日|祝日|休暇
c0039|morning|午前|朝
c0040|afternoon|午後|昼下がり
c0041|night|nighttime|夜間|夜
c0042|daily|every day|毎日|日次
c0043|weekly|every week|毎週|週次
c0044|monthly|every month|毎月|月次
c0045|yearly|annual|annually|every year|毎年|年次|年間
c0046|monday|月曜日|月曜
c0047|tuesday|火曜日|火曜
c0048|wednesday|水曜日|水曜
c0049|thursday|木曜日|木曜
c0050|friday|金曜日|金曜
c0051|saturday|土曜日|土曜
c0052|sunday|日曜日|日曜
c0053|spring|春季|春
c0054|summer|夏季|夏
c0055|autumn|秋季|秋
c0056|winter|冬季|冬
c0057|location|venue|premises|所在地|会場|開催場所|場所
c0058|address|住所|所在地住所
c0059|entrance|entry gate|入口|入り口|入場口
c0060|exit|出口|退場口
c0061|reception|front desk|information desk|受付|受け付け|フロント|案内所
c0062|lost and found|lost property|忘れ物|落とし物|遺失物
c0063|locker|ロッカー|手荷物預かり
c0064|restroom|toilet|bathroom|washroom|トイレ|お手洗い|化粧室
c0065|wheelchair|車椅子|車いす|車イス
c0066|accessibility|accessible|barrier free|バリアフリー|アクセシビリティ|障害者対応
c0067|elevator|lift|エレベーター|エレベータ|昇降機
c0068|stairs|staircase|階段
c0069|ramp|スロープ|傾斜路
c0070|disability|disabilities|障害者|障がい者|障碍者
c0071|child|children|kid|子供|子ども|こども|児童|小児
c0072|adult|grownup|大人|成人
c0073|infant|baby|toddler|乳児|幼児|赤ちゃん|乳幼児
c0074|senior citizen|older adult|elderly|高齢者|シニア|お年寄り
c0075|guardian|parent|保護者|親権者|父母
c0076|family|household|家族|世帯|家庭
c0077|age limit|minimum age|age restriction|年齢制限|対象年齢|何歳から|何歳以上
c0078|contact|inquiry|inquiries|enquiry|enquiries|問い合わせ|問合せ|問合わせ|連絡先
c0079|telephone|phone|call center|電話|コールセンター
c0080|email|e mail|電子メール|メールアドレス|メール
c0081|mailing|postal mail|postage|郵送|郵便|送料
# Travel and public infrastructure
c0083|transport|transportation|transit|交通|輸送|運送
c0084|public transit|public transportation|public transport|公共交通|公共輸送
c0085|commute|commuting|通勤|通学
c0086|travel|traveling|travelling|trip|journey|旅行|旅程|旅
c0087|tourism|sightseeing|tourist|観光|旅行者
c0088|tour|guided visit|見学|ツアー|案内付き
c0089|accommodation|lodging|hotel|宿泊|旅館|ホテル|宿泊施設
c0090|campground|campsite|camping|キャンプ|野営
c0091|pedestrian|walking|on foot|徒歩|歩行者|歩行
c0092|hiking|trekking|登山|ハイキング|トレッキング
c0093|trail|footpath|walking path|遊歩道|登山道|散策路
c0094|park|公園|緑地
c0095|bicycle|bike|cycling|cyclist|自転車|サイクリング|駐輪
c0096|parking|car park|駐車|パーキング
c0097|car|automobile|motor vehicle|自動車|車両|マイカー
c0098|bus|buses|coach service|バス|路線バス
c0099|shuttle|送迎|シャトル
c0100|taxi|cab|タクシー
c0101|train|rail|railroad|railway|鉄道|電車|列車
c0102|subway|metro|地下鉄
c0103|station|駅|停車場
c0104|bus stop|バス停|停留所
c0105|airport|空港|飛行場
c0106|aircraft|airplane|aeroplane|flight|航空機|飛行機|航空便
c0107|ferry|フェリー|渡船|連絡船
c0108|harbor|harbour|seaport|港湾|港
c0109|route|itinerary|経路|路線|ルート|道順
c0110|transfer|connection time|乗換|乗り換|乗継|乗り継
c0111|departure|depart|departing|出発|発車|始発
c0112|arrival|arrive|arriving|到着|着陸
c0113|delay|delayed|lateness|遅延|遅れ|遅刻
c0114|fare|運賃|乗車料金
c0115|distance|how far|距離|道のり
c0116|map|地図|マップ
c0117|road|street|道路|街路
c0118|highway|expressway|motorway|高速道路|自動車道
c0119|traffic|traffic congestion|渋滞|交通量
c0120|bridge|橋梁|橋
c0121|tunnel|トンネル
c0122|construction|building work|建設|施工|工事
c0123|infrastructure|インフラ|社会基盤
c0124|maintenance|servicing|保守|整備|メンテナンス|保全作業
c0125|repair|repairs|fixing|修理|補修|修繕
c0126|inspection|checkup|点検|検査|検品
c0127|replacement|replace|replacing|取替|取り替え|交換
c0128|installation|install|installed|installing|設置|導入|インストール
c0129|facility|facilities|設備|施設
c0130|equipment|apparatus|機器|器具|装置|機材
c0131|power outage|blackout|power failure|停電
c0132|drinking water|potable water|飲料水|飲み水
c0133|water supply|tap water|水道|給水|上水道
c0134|sewage|sewer|wastewater|下水|排水|汚水
# Society, administration and work
c0136|government|政府|行政
c0137|municipality|municipal|local government|自治体|市町村|地方公共団体|市役所
c0138|resident|residence|inhabitant|住民|居住|在住
c0139|citizen|市民|国民
c0140|community|neighborhood|neighbourhood|地域|コミュニティ|近隣
c0141|city|cities|urban|都市|市街地
c0142|village|rural|村落|農村
c0143|population|demographic|人口
c0144|census|国勢調査
c0145|birth|出生|出産
c0146|immigration|移民|入国
c0147|passport|旅券|パスポート
c0148|policy|policies|政策|方針
c0149|legislation|law|statute|法律|法令|法規
c0150|regulation|rules|規則|規制|規約
c0151|ordinance|条例
c0152|election|electoral|選挙
c0153|vote|voting|ballot|投票|選出
c0154|council|assembly|議会|評議会
c0155|public service|公共サービス|行政サービス
c0156|certificate|certification|証明書|証明|認定
c0157|license|licence|licensing|免許|許諾|ライセンス
c0158|contract|契約
c0159|insurance|保険
c0160|housing|residential|住宅|住居|住まい
c0161|rent|rental|renting|賃貸|家賃|レンタル
c0162|mortgage|住宅ローン
c0163|tax|taxes|taxation|税金|課税|納税
c0164|pension|年金
c0165|subsidy|subsidies|grant|financial aid|補助金|助成金|給付金
c0166|loan|融資|借入|ローン
c0167|interest rate|金利|利率
c0168|economy|economic|経済
c0169|inflation|インフレ|物価上昇
c0170|market|市場
c0171|income|所得|収入
c0172|expense|expenditure|spending|支出|経費
c0173|budget|予算
c0174|revenue|売上|収益|歳入
c0175|profit|利益|利潤
c0176|accounting|会計|経理
c0177|invoice|billing|bill|請求書|請求
c0178|receipt|領収書|レシート|受領書
c0179|currency|money|通貨|貨幣
c0180|banking|銀行
c0181|investment|investing|投資
c0182|trade|trading|貿易|取引
c0183|export|輸出|エクスポート
c0184|import|輸入|インポート
c0185|manufacturing|manufacture|製造|ものづくり
c0186|factory|factories|工場
c0187|industry|industries|industrial|産業|工業
c0188|supply chain|調達網|サプライチェーン
c0189|shipping|shipment|delivery|deliveries|配送|配達|発送|出荷
c0190|warehouse|倉庫
c0191|inventory|stock level|在庫|棚卸
c0192|purchase|buy|buying|purchased|購入|購買
c0193|sale|sales|selling|販売
c0194|product|製品|商品
c0195|customer|client|顧客|お客様|取引先
c0196|company|business|corporation|企業|会社|法人
c0197|startup|entrepreneurship|起業|創業|スタートアップ
c0198|employment|職業|雇用|就業
c0199|job|career|仕事|職種|求人
c0200|employee|worker|staff|従業員|職員|社員|スタッフ
c0201|recruiting|recruitment|hiring|採用|募集
c0202|salary|wage|payroll|給料|賃金|給与
c0203|internship|インターン
c0204|office|workplace|職場|事務所|オフィス
c0205|remote work|telework|working from home|在宅勤務|リモートワーク|テレワーク
c0206|leave of absence|paid leave|annual leave|休職|有給休暇|年休
c0207|volunteer|volunteering|ボランティア
c0208|meeting|conference|会議|会合|ミーティング|学会
c0209|agenda|議題|議事日程
c0210|minutes of meeting|meeting minutes|議事録
c0211|deadline extension|期限延長
c0212|project|プロジェクト|事業計画
c0213|department|部門|部署|担当課
c0214|approval|approve|approved|承認|承諾|決裁
c0215|submission|submit|submitted|提出|送信
c0216|notification|notify|notice|案内通知|通知|お知らせ
c0217|complaint|苦情|クレーム
c0218|survey|questionnaire|調査|アンケート
c0219|statistics|statistical|統計
c0220|report|reporting|報告|レポート
c0221|publication|published|publishing|出版|刊行|公表
c0222|archive|archives|archiving|保存記録|公文書|アーカイブ
c0223|records|記録|履歴
c0224|document|文書|書類|資料
c0225|confidential|confidentiality|機密|秘密|秘匿
c0226|privacy|personal information|personal data|プライバシー|個人情報|個人データ
c0227|consent|同意
c0228|safety|安全
c0229|accident|事故
c0230|emergency|urgent|緊急|非常時|応急
c0231|disaster|災害
c0232|disaster preparedness|disaster prevention|防災
c0233|evacuation|evacuate|避難
c0234|shelter|evacuation center|避難所|避難場所|一時避難
c0235|warning|alert|警報|注意報|注意喚起|警告
c0236|fire|火災|火事
c0237|public health|公衆衛生
c0238|health|健康
c0239|hospital|病院|医療機関
c0240|clinic|診療所|クリニック
c0241|healthcare|medical|医療
c0242|first aid|応急手当|救急
# Nature and energy
c0244|nature|natural world|自然
c0245|environment|environmental|環境
c0246|climate|climatic|気候
c0247|climate change|global warming|気候変動|地球温暖化|温暖化
c0248|weather|meteorology|meteorological|天気|気象|天候
c0249|forecast|forecasting|予報|予測
c0250|temperature|気温|温度
c0251|humidity|湿度
c0252|rain|rainfall|precipitation|雨量|降水|降雨|雨
c0253|heavy rain|torrential rain|豪雨|大雨
c0254|snow|snowfall|snowpack|積雪|降雪|雪
c0255|wind|風速|風
c0256|storm|嵐|暴風雨
c0257|typhoon|台風
c0258|hurricane|tropical cyclone|熱帯低気圧|ハリケーン
c0259|thunderstorm|lightning|雷雨|落雷|雷
c0260|heat wave|heatwave|猛暑|熱波
c0261|drought|干ばつ|渇水
c0262|flood|flooding|洪水|浸水|水害
c0263|landslide|土砂崩れ|地滑り|土砂災害
c0264|earthquake|seismic|地震|震動
c0265|tsunami|津波
c0266|volcano|volcanic|火山
c0267|eruption|噴火
c0268|geology|geological|地質
c0269|geography|geographic|地理
c0270|altitude|elevation|標高|高度
c0271|mountain|山岳|山
c0272|island|島
c0273|coast|coastal|shore|海岸|沿岸
c0274|beach|砂浜|海浜|ビーチ
c0275|ocean|sea|marine|海洋|海
c0276|sea level|海面水位|海面上昇
c0277|tide|tidal|潮汐|潮位|干潮|満潮
c0278|coral|coral reef|サンゴ|珊瑚
c0279|river|stream|河川|川
c0280|lake|湖
c0281|pond|池
c0282|groundwater|地下水
c0283|water quality|水質
c0284|water|水
c0285|wetland|marsh|湿地|湿原
c0286|forest|woodland|森林|樹林|森
c0287|tree|樹木|木
c0288|wood|timber|木材
c0289|soil|土壌|用土
c0290|agriculture|agricultural|farming|農業|農耕
c0291|farm|農場|牧場
c0292|crop|作物|農産物
c0293|rice|米|稲
c0294|planting|植え付け|植栽
c0295|harvest|harvesting|収穫
c0296|seed|種子|種まき|種苗
c0297|irrigation|灌漑|かんがい
c0298|fertilizer|fertiliser|肥料
c0299|garden|gardening|庭園|園芸|ガーデニング|庭
c0300|flower|floral|花
c0301|bloom|blossom|flowering|開花|見頃
c0302|plant|botany|botanical|植物
c0303|wildlife|野生生物|野生動物
c0304|animal|動物
c0305|pet|ペット|愛玩動物
c0306|dog|犬|イヌ
c0307|cat|猫|ネコ
c0308|bird|avian|野鳥|鳥類|鳥
c0309|insect|昆虫|虫
c0310|bee|honeybee|ミツバチ|蜜蜂
c0311|fish|魚類|魚
c0312|fishing|fisheries|fishery|漁業|釣り
c0313|habitat|生息地|生育地
c0314|ecology|ecological|生態
c0315|ecosystem|生態系
c0316|biodiversity|生物多様性
c0317|conservation|自然保護|保全
c0318|endangered|threatened species|絶滅危惧
c0319|pollution|contamination|汚染|公害
c0320|air quality|大気質|空気質
c0321|atmosphere|atmospheric|大気
c0322|carbon dioxide|co2|二酸化炭素
c0323|greenhouse gas|greenhouse gases|温室効果ガス
c0324|emission|排出
c0325|decarbonization|decarbonisation|脱炭素
c0326|waste|garbage|trash|rubbish|ごみ|ゴミ|廃棄物
c0327|recycling|recycle|recycled|リサイクル|再資源化
c0328|reuse|reusable|再利用|リユース
c0329|disposal|discard|処分|廃棄
c0330|sorting|sort|分別|仕分け|並べ替え|ソート
c0331|collection|collect|collected|回収|収集|採集
c0332|compost|composting|堆肥|コンポスト
c0333|plastic|プラスチック|樹脂
c0334|glass|ガラス
c0335|metal|金属
c0336|material|原料|材料|素材
c0337|resource|資源|リソース
c0338|energy|エネルギー
c0339|energy efficiency|energy saving|省エネ|エネルギー効率
c0340|renewable|renewables|再生可能|再エネ
c0341|solar|photovoltaic|太陽光|太陽熱
c0342|wind power|wind energy|風力
c0343|hydroelectric|hydropower|水力発電
c0344|geothermal|地熱
c0345|electricity|electric|electrical|電気|電力
c0346|generation of electricity|power generation|発電
c0347|fuel|燃料
c0348|battery|batteries|電池|バッテリー|バッテリ
c0349|charging|recharge|充電
c0350|electric vehicle|ev|電気自動車
# Science
c0352|science|scientific|科学
c0353|research|study|studies|研究
c0354|scientist|researcher|科学者|研究者
c0355|experiment|experimental|実験
c0356|laboratory|laboratories|lab|研究室|実験室
c0357|observation|observing|observe|observed|観測|観察
c0358|sample|sampling|試料|標本|サンプル
c0359|measurement|measure|measured|measuring|測定|計測
c0360|analysis|analyses|analytical|analyze|analyse|分析|解析
c0361|testing|test|exam|examination|試験|テスト|考査
c0362|evaluation|evaluate|evaluated|assessment|評価|査定
c0363|evidence|根拠|証拠|エビデンス
c0364|verification|verify|validation|検証|照合
c0365|citation|cite|reference|引用|参照|参考文献
c0366|journal|学術誌
c0367|paper|academic article|論文
c0368|preprint|プレプリント|査読前論文
c0369|peer review|査読
c0370|literature|文献|文学
c0371|result|outcome|結果|成果
c0372|method|procedure|technique|方法|手順|手法|やり方
c0373|theory|theoretical|理論
c0374|hypothesis|仮説
c0375|physics|物理学|物理
c0376|chemistry|chemical|化学
c0377|biology|biological|生物学
c0378|mathematics|math|mathematical|数学|算数
c0379|geometry|geometric|幾何
c0380|probability|確率
c0381|equation|方程式
c0382|ratio|proportion|比率|割合
c0383|average|mean value|平均
c0384|density|密度
c0385|quantity|amount|数量
c0386|volume|体積|容積
c0387|weight|mass|重量|質量|重さ
c0388|length|長さ
c0389|height|高さ
c0390|width|横幅|幅
c0391|depth|深さ|水深
c0392|speed|velocity|速度|速さ
c0393|pressure|圧力|気圧
c0394|frequency|周波数|頻度
c0395|light|optical|光|光学
c0396|laser|レーザー
c0397|wave|波動|波
c0398|sound|acoustic|acoustics|音響|音
c0399|noise|騒音|ノイズ
c0400|gravity|gravitation|重力|引力
c0401|magnet|magnetic|磁石|磁気
c0402|astronomy|astronomical|天文学|天文
c0403|space exploration|outer space|cosmos|space|宇宙
c0404|planet|惑星
c0405|star|stellar|恒星|星
c0406|moon|lunar|月面|月食
c0407|sun|太陽
c0408|earth|地球
c0409|satellite|人工衛星|衛星
c0410|orbit|orbital|軌道
c0411|telescope|望遠鏡
c0412|observatory|observatories|天文台|観測所
c0413|meteor|meteor shower|流星|流れ星
# Education, arts and leisure
c0415|education|educational|教育
c0416|learning|learn|学習|学ぶ
c0417|teacher|instructor|教員|先生|講師
c0418|student|pupil|学生|生徒
c0419|school|学校
c0420|university|universities|college|大学
c0421|classroom|教室
c0422|course|class|classes|講座|授業|コース
c0423|training|訓練|研修
c0424|lesson|レッスン
c0425|workshop|ワークショップ|体験会|講習会
c0426|seminar|セミナー|研究会
c0427|lecture|talk|講演|講義
c0428|scholarship|奨学金
c0429|tuition|授業料|学費
c0430|graduation|graduate|卒業
c0431|homework|assignment|宿題|課題
c0432|textbook|教科書
c0433|beginner|introductory|novice|初心者|初級|入門
c0434|advanced|上級|応用編
c0435|online|remote learning|オンライン|遠隔授業
c0436|participation|participate|joining|attend|attending|参加|出席
c0437|presentation|presenting|発表|プレゼン
c0438|language|linguistic|言語
c0439|japanese|日本語
c0440|english|英語
c0441|translation|translate|translated|翻訳
c0442|interpretation|interpreter|通訳
c0443|dictionary|dictionaries|辞書|辞典
c0444|history|historical|歴史|沿革
c0445|origin|origins|由来|起源
c0446|culture|cultural|文化
c0447|heritage|遺産|文化財
c0448|tradition|traditional|伝統
c0449|archaeology|archaeological|考古学|遺跡
c0450|architecture|architectural|建築
c0451|castle|城
c0452|temple|寺院|寺
c0453|shrine|神社
c0454|museum|博物館|資料館|ミュージアム
c0455|art gallery|art museum|gallery|galleries|美術館|ギャラリー
c0456|art|arts|artwork|fine art|美術|芸術|アート
c0457|artist|芸術家|アーティスト|作家
c0458|exhibit|exhibition|exhibiting|display|展示|展覧会|企画展
c0459|painting|paint|絵画|絵
c0460|drawing|sketch|描画|スケッチ
c0461|sculpture|彫刻
c0462|pottery|ceramics|陶磁器|陶芸|焼き物
c0463|craft|handicraft|工芸|工作|手芸
c0464|weaving|textile|織物|織り
c0465|sewing|縫製|裁縫
c0466|woodworking|carpentry|木工
c0467|design|designer|設計|デザイン
c0468|photography|photograph|photo|photographic|写真|撮影
c0469|camera|カメラ
c0470|film|movie|cinema|映画
c0471|video|映像|動画|ビデオ
c0472|recording|recorded|録音|録画
c0473|broadcast|broadcasting|放送
c0474|streaming|配信
c0475|music|musical|音楽
c0476|musician|音楽家|演奏者
c0477|instrument|楽器
c0478|concert|recital|演奏会|コンサート
c0479|orchestra|管弦楽|オーケストラ
c0480|piano|ピアノ
c0481|guitar|ギター
c0482|dance|dancing|舞踊|踊り|ダンス
c0483|theater|theatre|劇場|演劇
c0484|performance art|stage performance|公演|上演
c0485|festival|祭り|祭典|フェスティバル
c0486|event|催し|イベント|行事
c0487|audience|観客|聴衆
c0488|seat|seating|座席|客席
c0489|library|libraries|図書館|ライブラリー|ライブラリ
c0490|book|books|書籍|図書|本
c0491|novel|小説
c0492|author|writer|著者|執筆者
c0493|reading|read|読書|読む
c0494|borrow|borrowing|borrowed|loan period|lending|貸出|借り|貸し出
c0495|return|returning|returned|返却|返す|返送
c0496|magazine|雑誌|マガジン
c0497|newspaper|新聞
c0498|catalog|catalogue|目録|カタログ
c0499|sports|sport|スポーツ|運動
c0500|competition|tournament|contest|大会|競技|コンテスト
c0501|race|racing|レース|競走
c0502|running|jogging|ランニング|ジョギング
c0503|swimming|swim|水泳|泳ぐ
c0504|pool|プール
c0505|football|soccer|サッカー
c0506|baseball|野球
c0507|tennis|テニス
c0508|game|ゲーム|試合
c0509|fitness|exercise|体操|フィットネス
c0510|food|meal|食品|食事|食べ物
c0511|cooking|cook|cuisine|料理|調理
c0512|recipe|レシピ|作り方
c0513|ingredient|食材|原材料
c0514|allergy|allergies|allergen|アレルギー|アレルゲン
c0515|kitchen|台所|キッチン|調理室
c0516|bread|bakery|パン|ベーカリー
c0517|vegetable|野菜
c0518|fruit|果実|果物|フルーツ
c0519|coffee|コーヒー
c0520|tea|お茶|茶
c0521|water bottle|水筒
c0522|drink|beverage|飲料|飲み物
c0523|restaurant|レストラン|飲食店
c0524|cafe|café|カフェ|喫茶店
# Computing and engineering
c0526|technology|technological|技術|テクノロジー
c0527|engineering|工学
c0528|robot|robotics|ロボット
c0529|electronic|electronics|電子|エレクトロニクス
c0530|computer|computing|コンピュータ|コンピューター|パソコン|計算機
c0531|device|端末|デバイス
c0532|sensor|センサー|センサ
c0533|hardware|ハードウェア
c0534|software|ソフトウェア
c0535|app|application software|アプリ|アプリケーション
c0536|programming|coding|プログラミング
c0537|source code|ソースコード
c0538|developer|開発者
c0539|implementation|implement|implemented|実装
c0540|operating system|os|オペレーティングシステム
c0541|server|サーバー|サーバ
c0542|cloud computing|クラウド
c0543|network|networking|ネットワーク|通信網
c0544|internet|インターネット
c0545|website|web site|web page|サイト|ウェブページ|ホームページ
c0546|browser|ブラウザ|ブラウザー
c0547|wireless|wifi|wi fi|無線
c0548|signal|信号
c0549|communication|communications|通信|伝達
c0550|mobile phone|smartphone|cell phone|携帯電話|スマートフォン|スマホ
c0551|password|passphrase|パスワード|暗証番号
c0552|account|アカウント
c0553|authentication|authenticate|認証
c0554|login|log in|sign in|ログイン|サインイン
c0555|security|セキュリティ|情報保護
c0556|encryption|encrypted|暗号化
c0557|configuration|settings|configure|設定|構成
c0558|update|updating|updated|更新|アップデート
c0559|upgrade|バージョンアップ
c0560|version|バージョン|版
c0561|release|リリース|公開日
c0562|backup|back up|バックアップ
c0563|restore|restoration|recovery|復元|復旧
c0564|migration|migrate|移行
c0565|synchronization|synchronisation|sync|同期
c0566|compatibility|compatible|互換性|互換
c0567|download|ダウンロード
c0568|upload|アップロード
c0569|storage|ストレージ|保存|記憶装置
c0570|memory|メモリ
c0571|processor|cpu|プロセッサ|中央処理装置
c0572|gpu|graphics processor|画像処理装置
c0573|file|ファイル
c0574|folder|directory|フォルダ|ディレクトリ
c0575|format|形式|フォーマット
c0576|image|picture|画像
c0577|printer|printing|印刷|プリンター|プリンタ
c0578|scan|scanner|scanning|スキャン|スキャナ
c0579|spreadsheet|表計算|スプレッドシート
c0580|database|データベース|db
c0581|dataset|data set|データセット
c0582|data|データ
c0583|information retrieval|情報検索
c0584|search|searching|find|lookup|検索|探す|探し
c0585|engine|エンジン
c0586|semantic|semantics|意味的|意味
c0587|index|indexes|indices|indexing|索引|インデックス
c0588|vector|ベクトル
c0589|query|queries|クエリ|検索語
c0590|ranking|ranked|ランキング|順位
c0591|embedding|埋め込み
c0592|algorithm|アルゴリズム
c0593|function|関数
c0594|parameter|argument|引数|パラメータ
c0595|variable|変数
c0596|string|文字列
c0597|number|数値|番号
c0598|integer|整数
c0599|list|一覧|リスト
c0600|array|配列
c0601|exception|例外
c0602|error|fault|failure|エラー|障害|不具合
c0603|debug|debugging|デバッグ
c0604|log|logging|ログ
c0605|performance|性能|パフォーマンス
c0606|optimization|optimisation|optimize|optimal|最適化
c0607|latency|レイテンシ
c0608|compression|compress|compressed|圧縮
c0609|parallel|parallelism|並列
c0610|distributed|分散
c0611|machine learning|機械学習
c0612|deep learning|深層学習
c0613|artificial intelligence|ai|人工知能
c0614|large language model|llm|大規模言語モデル
c0615|natural language processing|nlp|自然言語処理
c0616|neural network|ニューラルネットワーク
c0617|model|モデル
c0618|accuracy|precision|精度|正確性
c0619|multilingual|多言語
c0620|inference|推論
c0621|automation|automatic|automated|automatically|自動化|自動
c0622|robotic arm|ロボットアーム
c0623|solid state drive|ssd|ソリッドステートドライブ
c0624|documentation|manual|handbook|説明書|マニュアル|ドキュメント|手引
c0625|guide|guidance|tutorial|ガイド|案内|チュートリアル
c0626|standard|規格|標準|基準
c0627|specification|仕様
c0628|open source|oss|オープンソース
`;

type Node = { next: Map<string, Node>; key?: string };
type Span = { key: string; start: number; end: number };
const root: Node = { next: new Map() };
// European words must match complete tokens. Japanese nouns can occur inside
// compounds. Spaces and hyphens separate tokens, sentence punctuation blocks
// a phrase. Token positions refer to the normalized text, in UTF-16 units.
const units = /[\p{Script=Latin}\p{M}\p{N}_]+|[^\s\u2010\u2011-]/gu;
const fold = (s: string) => s.normalize("NFKC").toLowerCase();
function add(alias: string, key: string, generated = false) {
  let n = root;
  for (const part of alias.match(units) ?? []) {
    let child = n.next.get(part);
    if (!child) {
      child = { next: new Map() };
      n.next.set(part, child);
    }
    n = child;
  }
  if (n.key && n.key !== key) {
    if (generated) return;
    throw Error("Duplicate concept alias: " + alias);
  }
  n.key = key;
}

const plurals = new Map<string, string>();
for (const line of glossary.trim().split("\n")) {
  if (line.startsWith("#") || !line) continue;
  const [id, ...aliases] = line.split("|");
  for (const alias of aliases) {
    const word = fold(alias);
    add(word, id);
    // Match regular English plurals without stripping arbitrary suffixes.
    if (!/^[a-z -]*[a-z]{3}$/.test(word) || /(?:s|ing|ed|ics)$/.test(word)) continue;
    const plural = /[^aeiou]y$/.test(word)
      ? word.slice(0, -1) + "ies"
      : word + (/(?:x|z|ch|sh)$/.test(word) ? "es" : "s");
    plurals.set(plural, id);
  }
}
for (const [alias, id] of plurals) add(alias, id, true);
plurals.clear();

function scan(text: string, visit: (key: string, start: number, end: number) => void, normalized=false) {
  const value = normalized?text:fold(text);
  // Look ahead only while matching a phrase. Do not allocate an array
  // containing every token of a long document or retain any input globally.
  const tokens = new RegExp(units);
  let first: RegExpExecArray | null;
  while ((first = tokens.exec(value)) !== null) {
    let n = root.next.get(first[0]);
    if (!n) continue;
    let key = n.key;
    let end = tokens.lastIndex;
    while (n.next.size) {
      const next = tokens.exec(value);
      if (!next) break;
      const child: Node | undefined = n.next.get(next[0]);
      if (!child) break;
      n = child;
      if (n.key) {
        key = n.key;
        end = tokens.lastIndex;
      }
    }
    tokens.lastIndex = end;
    if (!key) continue;
    // A single character is too ambiguous inside a larger Japanese compound.
    if (
      end - first.index === 1 &&
      (/[\p{Script=Han}\p{Script=Katakana}]/u.test(value.charAt(first.index - 1)) ||
        /[\p{Script=Han}\p{Script=Katakana}]/u.test(value.charAt(end)))
    )
      continue;
    visit(key, first.index, end);
  }
}

/** Sparse bilingual feature counts for one field. No document or query cache. */
export function concepts(text: string, normalized=false): Map<string, number> {
  const out = new Map<string, number>();
  scan(text, (key) => out.set(key, (out.get(key) ?? 0) + 1), normalized);
  return out;
}

/** Half-open UTF-16 ranges on text.normalize("NFKC").toLowerCase(). */
export function conceptSpans(text: string): Span[] {
  const out: Span[] = [];
  scan(text, (key, start, end) => out.push({ key, start, end }));
  return out;
}
