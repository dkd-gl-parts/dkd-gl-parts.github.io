(function () {
  "use strict";

  var STORAGE_KEY_PREFIX = "dcats_concierge_pet_v1:";
  var EXCLUDED_SCREENS = { boot: true, login: true, forgot: true, reset: true };
  var PETS = {
    suzuto: { copyKey: "suzuto", className: "is-suzuto", travelRows: { right: "running-right", left: "running-left" } },
    rinna: { copyKey: "rinna", className: "is-rinna", travelRows: { right: "running-right", left: "running-left" } }
  };
  var TRAVEL_TURN_DELAY = 220;
  var GAZE_MIN_DISTANCE = 112;
  var GAZE_DISTANCE_RATIO = .82;
  // Visible-height ratios keep the approved gaze art aligned to the idle baseline; cap at 1.15 to avoid cell-edge clipping.
  var GAZE_FRAME_SCALES = {
    suzuto: [1.005, 1.005, 1.005, 1, 1, 1.01, 1.015, 1.048, 1.026, 1.021, 1.015, 1.015, 1.015, 1.015, 1.015, 1.01],
    rinna: [1.005, 1, 1.005, 1.026, 1.053, 1.106, 1.15, 1.15, 1.138, 1.131, 1.131, 1.125, 1.125, 1.138, 1.138, 1.138]
  };
  var MODES = { active: true, horizontal: true, vertical: true, fixed: true, off: true };
  var ROWS = {
    idle: { row: 0, durations: [280, 110, 110, 140, 140, 320] },
    "running-right": { row: 1, durations: [120, 120, 120, 120, 120, 120, 120, 220] },
    "running-left": { row: 2, durations: [120, 120, 120, 120, 120, 120, 120, 220] },
    waving: { row: 3, durations: [140, 140, 140, 280] },
    jumping: { row: 4, durations: [140, 140, 140, 140, 280] },
    failed: { row: 5, durations: [140, 140, 140, 140, 140, 140, 140, 240] },
    waiting: { row: 6, durations: [150, 150, 150, 150, 150, 260] },
    running: { row: 7, durations: [120, 120, 120, 120, 120, 220] },
    review: { row: 8, durations: [150, 150, 150, 150, 150, 280] }
  };
  var STOP_GESTURE_ORDER = ["settle", "bow", "escort", "handshake", "shy", "welcome"];
  var FIXED_ACTIVITY_ORDER = ["greeting", "bow", "guide", "review", "writing"];
  var DESK_ROWS = {
    idle: { row: 0, durations: [1400, 120, 160, 1320] },
    greeting: { row: 1, durations: [260, 300, 300, 440] },
    bow: { row: 2, durations: [300, 440, 700, 440] },
    guide: { row: 3, durations: [280, 400, 900, 400] },
    review: { row: 4, durations: [400, 500, 800, 400] },
    writing: { row: 5, durations: [360, 500, 600, 440] }
  };
  var DESK_STATE_ROWS = { idle: "idle", waiting: "idle", waving: "greeting", jumping: "greeting", failed: "bow", running: "writing", review: "review" };
  var STOP_GESTURES = {
    settle: { column: 0, enter: 180, hold: 620, exit: 260 },
    bow: { column: 1, enter: 260, hold: 850, exit: 320 },
    escort: { column: 2, enter: 260, hold: 1000, exit: 300 },
    handshake: { column: 3, enter: 260, hold: 1100, exit: 320 },
    shy: { column: 4, enter: 300, hold: 1000, exit: 350 },
    welcome: { column: 5, enter: 260, hold: 950, exit: 320 }
  };
  var COPY = {
    ja: {
      businessTitle: "販売王テスト実行",
      businessOffered: "私がこのテストを行います。「やってほしい」と返信すると開始します。「キャンセル」で取り消せます。",
      businessRunning: "販売王で処理しています。完了するまでお待ちください。",
      businessCompleted: "確認できました。販売王からテスト伝票1件を書き出し、取込元CSVとの一致を確認しました。",
      businessUnknown: "結果の確認が必要です。再取込は行いません。「販売王のテスト結果確認」と依頼してください。",
      businessStopped: "完了を確認できず停止しました。テスト用の連携設定を確認してください。",
      businessCancelled: "取り消しました。取込を開始していた場合は結果の確認が必要です。",
      businessLogin: "自動ログイン",
      businessPreflight: "対象を確認",
      businessTransfer: "バックアップ・取込・書出し・内容照合",
      businessSetup: "最初にコンシェルジュ設定で、テスト用の端末登録と準備済みテストCSVの指定を行ってください。実運用会社には取り込みません。",
      rootLabel: "D-CATSコンシェルジュ",
      stateWorking: "処理しています。少しお待ちください。",
      stateWaiting: "確認をお待ちしています。",
      stateReview: "内容を確認しています。",
      stateFailed: "うまくいきませんでした。もう一度確認します。",
      stateSuccess: "完了しました。",
      stateGreeting: "いつでもお手伝いします。",
      launcher: "コンシェルジュ",
      settingsTitle: "コンシェルジュ設定",
      closeSettings: "設定を閉じる",
      questionTitle: "{name}に質問",
      answerTitle: "{name}からの回答",
      answeredQuestion: "今回の質問を見る",
      answerOnly: "回答だけ",
      showQuestion: "質問欄",
      closeQuestion: "質問画面を閉じる",
      moveQuestion: "見出しをドラッグして移動。矢印キーでも移動できます。Homeキーでキャラの横に戻します。",
      chooseCharacter: "コンシェルジュを選ぶ（1体のみ表示）",
      suzuto: "スズト",
      rinna: "リンナ",
      motionLegend: "動き方",
      modeActive: "よく動く",
      modeHorizontal: "横移動だけ",
      modeVertical: "縦移動だけ",
      modeFixed: "定位置",
      modeOff: "非表示",
      help: "選択した1体だけを読み込みます。「よく動く」は操作部品を避けて歩き、「横移動だけ」「縦移動だけ」は指定した一方向に歩きます。「定位置」はマウスを追わず、置いた場所で手振り・お辞儀などのしぐさを見せます。PCの販売管理では、どのモードも左の検索結果側の専用エリアに収めます。OSの「視差効果を減らす」が有効な場合も静止します。",
      openSettings: "{name}の設定を開く",
      openQuestion: "{name}に質問する",
      launcherOff: "コンシェルジュを表示",
      switched: "{name}に切り替えました。",
      activeMessage: "元気にご案内します。",
      horizontalMessage: "横方向に歩いてご案内します。",
      verticalMessage: "縦方向に歩いてご案内します。",
      fixedMessage: "案内デスクに座って、お迎えします。",
      floatingLegend: "画面外表示",
      floatingOpen: "常に前面の小窓で表示",
      floatingReturn: "D-CATS画面に戻す",
      floatingHelp: "D-CATSを開いている間、常に前面で表示します。小窓は好きな場所へ移動できます。",
      floatingCost: "追加料金：0円（ブラウザ標準機能）",
      floatingUnsupported: "このブラウザはフローティング表示に対応していません。",
      floatingOpening: "フローティングウィンドウを開いています。",
      floatingActive: "常に前面の小窓で表示中です。",
      floatingFailed: "フローティングウィンドウを開けませんでした。ブラウザの設定を確認してください。",
      aiLegend: "コンシェルジュに相談（管理者テスト）",
      aiHelp: "使い方の質問、困っていること、改善してほしいことをそのまま入力してください。内容から判断し、回答または依頼の確認画面を表示します。画面移動や業務データの変更は自動実行しません。",
      aiQuestionLabel: "相談内容",
      aiPlaceholder: "例：受注の確認方法は？／検索ボタンが反応しない／検索条件を保存したい",
      aiAsk: "送信",
      aiPrivacy: "送信した本文・画像・AI回答・エラーは、管理者だけが確認できる相談ログに保存します。入力途中の下書きは保存しません。送信前に文章と画像を確認し、顧客・受注情報、価格、個人情報、パスワード、APIキーは含めないでください。質問文・表示言語・画面名・選んだ画像と、サーバーで確認した権限・受注準備の可否を、送信時にOpenAIへ送ります。",
      aiLogUnavailable: "相談ログを保存できなかったため、AIへの送信を止めました。時間をおいて確認してください。",
      aiMessagePending: "この相談は処理中、または結果が未確定です。管理画面の相談ログを確認してください。自動では再送しません。",
      aiImage: "画像を添付（任意・1枚）",
      aiImageHint: "質問欄またはここを選び、Ctrl+V／⌘Vで画像を貼り付けられます。PNG・JPEG・WebP、10MB以内。送信前に確認・削除できます。",
      aiImageRemove: "画像を外す",
      aiImageReading: "画像を確認しています。",
      aiImageInvalid: "画像を読み込めません。PNG・JPEG・WebPの画像を1枚、10MB以内で選んでください。",
      aiImageLarge: "画像が大きすぎます。範囲を絞った画像を選んでください。",
      aiTokenTitle: "トークンメーター（直近の質問）",
      aiTokenTotal: "{total} トークン",
      aiTokenParts: "入力 {input} ／ 出力 {output}",
      aiTokenHint: "APIから返された直近の質問のトークン内訳です。契約の残量・残高ではありません。",
      aiTokenUnknown: "トークン数は取得できませんでした。",
      aiIdle: "内容を入力して送信してください。",
      aiFollowup: "続けて質問する",
      aiNewQuestion: "新しい質問",
      aiHistory: "これまでの会話",
      aiHistoryQuestion: "質問",
      aiHistoryAnswer: "回答",
      aiConversationHint: "追加質問では直近の会話文も送信します（画像は引き継ぎません）。窓を閉じると会話を区切ります。",
      aiWorking: "回答を確認しています。",
      aiDone: "回答",
      aiInvalidQuestion: "1～800文字で質問を入力してください。",
      aiNotConfigured: "AIの管理者設定が未完了です。システム管理者へ連絡してください。",
      aiConfigurationInvalid: "AIの管理者設定を確認してください。",
      aiForbidden: "システム管理者として再ログインしてからお試しください。",
      aiRateLimited: "AIが混み合っています。少し待ってからもう一度お試しください。",
      aiProviderFailed: "AIから回答を取得できませんでした。時間をおいてもう一度お試しください。",
      aiFailed: "AIに接続できませんでした。時間をおいてもう一度お試しください。",
      aiGuide: "案内先：{screen} — {reason}",
      aiScreenOpen: "{screen}を開く",
      aiScreenOpening: "画面と権限を確認しています…",
      aiScreenOpened: "D-CATS本体で画面を開きました。",
      aiScreenDraft: "入力・選択中または処理中の作業を保護するため、移動を止めました。必要な作業を保存・完了し、メニューへ戻ってから開いてください。",
      aiScreenUnavailable: "この画面は現在開けません。権限・機能の状態や、対象の商品・得意先の選択を確認してください。",
      aiScreenStale: "画面やログイン状態が変わったため、移動を止めました。現在の画面から再度ご相談ください。",
      aiTestOrderNote: "D-CATS開発テスト得意先の受注入力画面を開きます。ここではまだ登録しません。商品・数量などを選び、価格・在庫を確認して登録を確定してください。テスト受注でも、確定時には本番在庫を予約します。保存済みのテスト用カートがある場合は内容も確認してください。",
      aiTestOrderOpen: "テスト受注の入力画面を開く（未登録）",
      aiTestOrderOpening: "権限とテスト得意先を確認しています…",
      aiTestOrderCartBusy: "入力中または登録処理中の受注があります。既存の入力を確認・完了してから、もう一度お試しください。入力内容は変更していません。",
      aiTestOrderFailed: "受注権限・機能設定またはテスト得意先を確認できませんでした。入力画面は開いていません。再度質問するか、受注・出荷管理の設定を確認してください。",
      aiTestOrderOpened: "テスト受注の入力画面を開きました。受注はまだ登録していません。",
      bridgeLegend: "Windows業務連携（管理者テスト）",
      bridgeCheck: "Windows連携を確認",
      bridgeHelp: "連携キューの確認、CSV事前検査、固定フォルダー表示、販売王25の起動を利用できます。承認済み端末の単回ログインは下の管理者テスト欄から行います。端末申請だけではログインやCSV取込は有効になりません。",
      bridgeInboxHelp: "CSVをWindows受信フォルダーへ置き、ファイル名だけを入力してください。フォルダー：%LOCALAPPDATA%\\D-CATS\\HanbaiOhBridge\\inbox",
      bridgeDesktopHelp: "テスト会社への自動取込は、下の「開発テスト売上の取込」から実行できます。事前に端末とログインの照合が必要です。",
      bridgeOpenTestFolder: "取込待ちフォルダーを開く",
      bridgeLaunchHanbaioh: "販売王25を起動",
      loginLegend: "販売王ログイン（管理者テスト）",
      companyLegend: "実運用会社の販売王連携（管理者テスト）",
      companyTarget: "大光電機株式会社 2023年度 / DKD551-PC\\SORIMACHI2017 / yamamoto",
      companyAccountHelp: "各担当者の初回だけ、専用登録ツールで販売王ログイン用パスワードを入力し、保護保存します。登録後の連動では再入力は不要です。販売王側でパスワードを変更した場合は、新しいパスワードを再登録してください。",
      companyRegistrationGuide: "初回登録・パスワード再登録の手順",
      companyRegistrationStep1: "1. 受注・出荷管理の「データ連携」から「業務連携」を開き、「販売王パスワードを登録・再登録」を押します。",
      companyRegistrationStep2: "2. 専用入力画面に表示された会社・接続先・販売王IDを確認し、新しいパスワードを2回入力して保存します。入力は非表示です。登録済みの場合は再登録の画面になります。",
      companyRegistrationStep3: "3. 保存完了後の連動では販売王パスワードの再入力は不要です。再登録はD-CATSが使う保存パスワードを更新します。販売王側のパスワード変更は販売王で行ってください。",
      companyRegistrationSafety: "登録・再登録には本人確認が必要です。登録券の発行後3分以内に入力してください。結果不明の操作は再送せず、販売王の状態を確認してください。再登録だけで連動を自動再開しません。",
      companyLogin: "保存済みパスワードで販売王にログイン",
      companyCsvHelp: "3種類を別々に処理します。準備するCSVはPCの連携受信フォルダに置き、同じファイルを選択してください。現在は形式検査と取込待ちまで対応しています。実運用会社への取込・出力は準備中です。",
      companyproducts: "商品台帳",
      companycustomers: "得意先台帳",
      companysales: "売上",
      companyCsvFile: "受信フォルダのCSV",
      companyPrepare: "CSVを検査して取込待ちへ",
      companyExportPending: "販売王から出力（準備中）",
      companyIdle: "会社別の本人対応・承認端末・初回パスワード登録が必要です。",
      companyWorking: "本人・会社・端末を確認し、連携処理を実行しています。",
      companyLoginVerified: "yamamotoのログインと、同じ販売王プロセスの会社・本人対応を確認しました。",
      companyPrepared: "この種類のCSVを取込待ちへ準備しました。販売王への取込はまだ行っていません。",
      companyUnverified: "連携結果を確認できません。設定と販売王の状態を確認してください。販売王側でパスワードを変更した場合は「初回登録・パスワード再登録の手順」から再登録できます。結果不明の操作は再送しないでください。",
      salesLegend: "開発テスト売上の取込",
      salesHelp: "ログイン確認後、準備済みCSVを指定してください。D-CATS連携テスト（実データ禁止）へ、DEV-ORDER-001の1行だけを取り込みます。新しいローカルバックアップ、エラーチェック、読戻しまで自動実行します。",
      salesFile: "準備済みCSVファイル名",
      salesSubmit: "テスト売上を1回取り込む",
      salesIdle: "承認済み端末の申請ファイルと、準備済みCSVを選択してください。",
      salesWorking: "バックアップ・検査・単回取込・読戻しを実行しています。販売王の画面を操作せずお待ちください。",
      salesVerified: "伝票 {slip} の取込と販売王側の読戻しを確認しました。",
      salesPresent: "伝票 {slip} は既に同じ内容で登録されています。追加取込は行いませんでした。",
      salesStopped: "取込処理を停止しました（{code}）。同じCSVを再送せず、販売王の画面と記録を確認してください。",
      salesUnknown: "取込結果を確認できません。同じCSVを再送せず、販売王の画面と記録を確認してください。",
      salesInvalidFile: "準備済みの hanbaioh-sales-test-9xxxxx-ハッシュ-55.csv を指定してください。",
      loginHelp: "上の端末申請ファイルを選択し、承認済み端末とテスト会社への連携を確認します。既に開いている販売王では停止します。送信は1回だけで、自動再試行しません。",
      loginSubmit: "テスト会社へ1回ログイン",
      loginIdle: "ログイン設定と端末承認の確認後に利用できます。",
      loginNeedDevice: "この管理者の端末申請ファイルを選択してください。再申請・再承認は不要です。",
      loginWorking: "販売王の状態を確認し、承認済みのログインを1回だけ送信しています。",
      loginVerified: "テスト会社へのログインと、送信前後の利用者・会社の一致を確認しました。取込は実行していません。",
      loginUnavailable: "ログイン連携の設定が未完了、または端末・利用者の割当が無効です。管理者へ連絡してください。",
      loginForbidden: "管理者セッションを確認できません。D-CATSへ再ログインしてください。",
      loginUnknown: "ログイン結果を確認できません。再送信せず、販売王の画面と利用者・会社を確認してください。",
      loginAlreadyRunning: "販売王は既に開いています。別ログインせず、現在の利用者と会社を確認してください。",
      loginNotInstalled: "このPCの販売王25を確認できません。導入済みのPCで管理者に確認してください。",
      loginTargetMismatch: "販売王の会社・接続先・画面を確認できないため停止しました。管理者が設定を確認してください。",
      loginRefused1006: "販売王がログインを拒否しました（1006）。利用枠や接続設定を管理者に確認してください。再試行や利用者情報の初期化は行いません。",
      loginRefused: "販売王がログインを受け付けませんでした。画面のエラーを管理者に確認してください。再試行は行いません。",
      bridgeSalesFile: "売上CSVファイル名",
      bridgeCustomerFile: "得意先CSVファイル名",
      bridgePrepareSales: "売上CSVを検査して待機",
      bridgeStageTestSales: "テスト会社用CSVを準備",
      bridgePrepareCustomer: "得意先CSVを検査して確認待ち",
      bridgeCost: "追加料金：0円（D-CATS・Windows連携機能）",
      bridgeIdle: "未確認です。",
      bridgeWorking: "Windows連携を確認しています。",
      bridgeSalesWorking: "売上CSVを検査しています。元ファイルは変更しません。",
      bridgeTestSalesWorking: "テスト会社専用データを確認し、販売王用CSVを準備しています。",
      bridgeCustomerWorking: "得意先CSVを検査しています。元ファイルは変更しません。",
      bridgeFolderWorking: "固定の取込待ちフォルダーを開いています。",
      bridgeLaunchWorking: "販売王25の起動状態を確認しています。",
      bridgeSuccess: "接続できました。連携キューは{count}件です。",
      bridgeSalesPrepared: "売上CSVを{rows}行・{slips}伝票・警告{warnings}件で待機キューへ準備しました。",
      bridgeTestSalesStaged: "{company}専用CSV「{file}」を取込待ちへ準備しました。販売王への取込は会社名を確認して手動で行ってください。",
      bridgeTestSalesExisting: "同じテスト会社用CSVは準備済みです。「{file}」を使用してください。販売王への取込は会社名を確認して手動で行ってください。",
      bridgeCustomerPrepared: "得意先CSVを{rows}行・{customers}得意先・警告{warnings}件で確認待ちに準備しました。",
      bridgeFolderOpened: "取込待ちフォルダーを開きました。販売王への取込は会社名を確認して手動で行ってください。",
      bridgeHanbaiohLaunched: "販売王25を起動しました。「D-CATS連携テスト（実データ禁止）」を確認してから手動で取り込んでください。",
      bridgeHanbaiohAlreadyRunning: "販売王25はこのPCで起動済みです。別ログインは行いません。［ツール→利用状況］のユーザー名と画面上部のデータ名称を確認し、割当と違えば取込を止めて管理者へ連絡してください。",
      bridgeHanbaiohAlreadyRunningBubble: "販売王は起動中です。利用者と会社データを確認してください。",
      bridgeHanbaiohStateUnverified: "販売王25の起動状態を確認できません。同じPCで別ログインを試さず、販売王の画面・利用者・データ名称を確認してください。不明な場合は取込を止めて管理者へ連絡してください。",
      bridgeHanbaiohStateUnverifiedBubble: "販売王の起動状態が不明です。別ログインを試さないでください。",
      bridgePreparedExisting: "同じCSVは準備済みです。既存の待機データを使用します。",
      bridgeInvalidFileName: "受信フォルダー内のCSVファイル名だけを入力してください。",
      bridgeFileMissing: "受信フォルダーにCSVが見つかりません。ファイル名と保存場所を確認してください。",
      bridgeValidationFailed: "CSVの事前検査で修正箇所が見つかりました：{detail}",
      bridgeUnavailable: "Windows連携を起動できません。拡張機能と連携アプリを確認してください。",
      bridgeTimeout: "Windows連携から応答がありませんでした。もう一度確認してください。",
      bridgeForbidden: "システム管理者として再ログインしてから確認してください。",
      bridgeFailed: "Windows連携を確認できませんでした。時間をおいてもう一度お試しください。",
      enrollLegend: "販売王パイロット端末の申請（管理者）",
      enrollHelp: "このPCで作成した公開鍵の .enrollment.json ファイルだけを選択します。秘密鍵やパスワードは送らないでください。申請後も承認・販売王ログインはできません。",
      enrollFile: "端末申請ファイル",
      enrollSubmit: "承認待ちで申請",
      enrollIdle: "端末はまだ申請していません。",
      enrollWorking: "公開鍵を申請しています。",
      enrollInvalidFile: "この管理者の端末申請ファイルを選択してください。秘密鍵ファイルは選べません。",
      enrollForbidden: "管理者セッションを確認できません。再ログインしてから申請してください。",
      enrollUnavailable: "端末申請は現在無効です。管理者へ連絡してください。",
      enrollAccepted: "承認待ちで申請しました。端末ID：{device}／指紋：{fingerprint}。管理者が別経路で指紋を照合するまで利用できません。",
      enrollUncertain: "申請結果を確認できません。再送信せず、端末IDと指紋を管理者に伝えて登録状態を確認してください。",
      reviewLegend: "販売王パイロット端末の承認（管理者）",
      reviewHelp: "上の公開鍵ファイルを選ぶと端末IDと指紋を表示します。このPCの鍵と本番申請を別経路で照合してから承認してください。承認しても販売王ログインは有効になりません。",
      reviewConfirm: "端末ID・本人・指紋を別経路で照合しました",
      reviewSubmit: "この端末を承認",
      reviewIdle: "上の公開鍵ファイルを選択してください。",
      reviewReady: "照合対象：端末ID {device}／指紋 {fingerprint}",
      reviewInvalidFile: "この管理者の公開鍵ファイルを選択してください。",
      reviewWorking: "監査付きで端末を承認しています。",
      reviewForbidden: "管理者セッションを確認できません。承認結果を管理者に確認してください。",
      reviewUnavailable: "端末承認は現在無効です。管理者へ連絡してください。",
      reviewConflict: "申請状態または指紋が一致しません。再送信せず、管理者に確認してください。",
      reviewApproved: "端末 {device} を承認しました。販売王ログインは引き続き無効です。",
      reviewUncertain: "承認結果を確認できません。再送信せず、端末状態と審査記録を管理者に確認してください。",
      backupLegend: "バックアップ用パスワードの登録（管理者）",
      backupHelp: "承認済み端末の公開鍵ファイルを選び、PCの登録ツールを先に開いてください。登録券を発行・コピーし、60秒以内に登録ツールへ貼り付けてパスワードを入力します。パスワードはこの画面に入力しません。",
      backupIssue: "登録券を発行する",
      backupCopy: "登録券をコピー",
      backupTicket: "60秒間有効な登録券",
      backupIdle: "登録券はまだ発行していません。承認済み端末の公開鍵ファイルとPCの登録ツールを準備してください。",
      backupWorking: "承認済み端末を確認しています。",
      backupReady: "登録券を発行しました。PCの登録ツールへ貼り付けてください。",
      backupCopied: "登録券をコピーしました。PCの登録ツールへ貼り付けてください。",
      backupExpired: "登録券の有効期限が切れました。PCの登録ツールを開いてから再発行してください。",
      backupUnavailable: "パスワード登録は現在利用できません。管理者に確認してください。",
      backupForbidden: "管理者として再ログインし、承認済み端末のファイルを選んでください。",
      backupCopyFailed: "コピーできませんでした。登録券を選択してコピーしてください。"
    },
    en: {
      businessTitle: "Sales King test run",
      businessOffered: "I can run this test. Reply 'yes' to start, or 'cancel'.",
      businessRunning: "Working in Sales King. Please wait.",
      businessCompleted: "Verified: one test slip was exported from Sales King and matched to the source CSV.",
      businessUnknown: "The outcome needs checking. Do not import again. Request test result verification.",
      businessStopped: "Stopped before a verified completion. Check the test connection settings.",
      businessCancelled: "Cancelled. An import already dispatched still requires result verification.",
      businessLogin: "Automatic login",
      businessPreflight: "Checking target",
      businessTransfer: "Backup, import, export and content verification",
      businessSetup: "Register the test device and select the prepared test CSV in Concierge settings first.",
      rootLabel: "D-CATS Concierge",
      stateWorking: "Processing. Please wait.",
      stateWaiting: "Waiting for your confirmation.",
      stateReview: "Reviewing the details.",
      stateFailed: "That did not work. I will check again.",
      stateSuccess: "Done.",
      stateGreeting: "I am always here to help.",
      launcher: "Concierge",
      settingsTitle: "Concierge settings",
      closeSettings: "Close settings",
      questionTitle: "Ask {name}",
      answerTitle: "Answer from {name}",
      answeredQuestion: "View your question",
      answerOnly: "Answer only",
      showQuestion: "Question",
      moveQuestion: "Drag the heading or use arrow keys to move. Press Home to return beside the character.",
      closeQuestion: "Close question window",
      chooseCharacter: "Choose a concierge (only one appears)",
      suzuto: "Suzuto",
      rinna: "Rinna",
      motionLegend: "Movement",
      modeActive: "Active",
      modeHorizontal: "Horizontal only",
      modeVertical: "Vertical only",
      modeFixed: "Stay put",
      modeOff: "Hide",
      help: "Only the selected concierge is loaded. Active mode avoids controls. Horizontal only and Vertical only restrict walking to one direction. Stay put waves, bows and shows other gestures where you place it, without following the pointer. In desktop Sales management, every mode stays in the reserved area beside the left-hand results. Motion also stops when your OS requests reduced motion.",
      openSettings: "Open {name}'s settings",
      openQuestion: "Ask {name}",
      launcherOff: "Show concierge",
      switched: "Switched to {name}.",
      activeMessage: "I will guide you actively.",
      horizontalMessage: "I will move horizontally.",
      verticalMessage: "I will move vertically.",
      fixedMessage: "I will welcome you from my reception desk.",
      floatingLegend: "Floating display",
      floatingOpen: "Show in an always-on-top window",
      floatingReturn: "Return to the D-CATS window",
      floatingHelp: "The concierge stays on top while D-CATS is open. Move the small window anywhere you like.",
      floatingCost: "Additional charge: \u00a50 (browser feature)",
      floatingUnsupported: "This browser does not support floating display.",
      floatingOpening: "Opening the floating window.",
      floatingActive: "Showing in an always-on-top window.",
      floatingFailed: "The floating window could not be opened. Check your browser settings.",
      aiLegend: "Talk to the concierge (admin pilot)",
      aiHelp: "Describe a question, a problem or an improvement in the same field. We will answer or prepare a request for your review. No navigation or business data changes are performed automatically.",
      aiQuestionLabel: "Message",
      aiPlaceholder: "Example: How do I view orders? / Search does not respond / I want to save search filters",
      aiAsk: "Send",
      aiPrivacy: "Submitted text, images, AI replies and errors are saved privately for administrators. Unsent drafts are not saved. Review before sending; exclude customer/order data, prices, personal data, passwords and API keys. Your question, language, screen name, selected image and server-verified role/order-entry availability are sent to OpenAI on submission.",
      aiLogUnavailable: "The consultation log could not be saved, so the AI request was stopped. Please check again later.",
      aiMessagePending: "This message is processing or its outcome is unknown. Check the administrator message log. It will not be resent automatically.",
      aiImage: "Attach an image (optional, one image)",
      aiImageHint: "Select the question field or here and paste an image with Ctrl+V / ⌘V. PNG, JPEG or WebP up to 10 MB. Review or remove it before sending.",
      aiImageRemove: "Remove image",
      aiImageReading: "Checking the image.",
      aiImageInvalid: "Choose one PNG, JPEG or WebP image up to 10 MB.",
      aiImageLarge: "The image is too large. Select a smaller area.",
      aiTokenTitle: "Token meter (latest question)",
      aiTokenTotal: "{total} tokens",
      aiTokenParts: "Input {input} / Output {output}",
      aiTokenHint: "Tokens returned by the API for the latest question, not your account balance or remaining quota.",
      aiTokenUnknown: "Token count is unavailable.",
      aiIdle: "No question has been asked yet.",
      aiFollowup: "Ask a follow-up",
      aiNewQuestion: "New question",
      aiHistory: "Earlier conversation",
      aiHistoryQuestion: "Question",
      aiHistoryAnswer: "Answer",
      aiConversationHint: "Follow-ups also send recent conversation text, not earlier images. Closing this window starts a new conversation.",
      aiWorking: "Checking the answer.",
      aiDone: "Answer",
      aiInvalidQuestion: "Enter a question between 1 and 800 characters.",
      aiNotConfigured: "AI administrator setup is incomplete. Contact the system administrator.",
      aiConfigurationInvalid: "Check the AI administrator settings.",
      aiForbidden: "Sign in again as a system administrator and retry.",
      aiRateLimited: "AI is busy. Wait a moment and try again.",
      aiProviderFailed: "AI could not return an answer. Please try again later.",
      aiFailed: "AI could not be reached. Please try again later.",
      aiGuide: "Suggested screen: {screen} — {reason}",
      aiScreenOpen: "Open {screen}",
      aiScreenOpening: "Checking the screen and permissions…",
      aiScreenOpened: "Opened the screen in the main D-CATS window.",
      aiScreenDraft: "Navigation stopped to protect edited selections, inputs or work in progress. Save/finish your work and return to the menu before opening the screen.",
      aiScreenUnavailable: "This screen is unavailable. Check permissions, feature availability and the selected product/customer.",
      aiScreenStale: "Navigation stopped because the screen or login changed. Ask again from the current screen.",
      aiTestOrderNote: "Open order entry for the dedicated D-CATS development test customer. Nothing is registered yet. Select products and quantities, review prices and stock, then confirm registration. Even test orders reserve REAL production stock when registered. Review any saved test cart too.",
      aiTestOrderOpen: "Open test order entry (not registered)",
      aiTestOrderOpening: "Checking permission and the test customer…",
      aiTestOrderCartBusy: "An order cart or registration is already in progress. Review and finish it before trying again. Your entries have not been changed.",
      aiTestOrderFailed: "Order permission, feature availability or the test customer could not be verified. No entry screen was opened. Ask again or check Orders and shipping settings.",
      aiTestOrderOpened: "Test order entry is open. No order has been registered.",
      bridgeLegend: "Windows integration (admin pilot)",
      bridgeCheck: "Check Windows integration",
      bridgeHelp: "Check the queue, validate CSV files, open the fixed folder or launch Sales King 25. Approved devices can use the administrator test sign-in below. Device enrollment alone does not enable sign-in or CSV import.",
      bridgeInboxHelp: "Place the CSV in the Windows inbox and enter only its file name. Folder: %LOCALAPPDATA%\\D-CATS\\HanbaiOhBridge\\inbox",
      bridgeDesktopHelp: "Use Development test sale import below after verifying the device and sign-in.",
      bridgeOpenTestFolder: "Open import-ready folder",
      bridgeLaunchHanbaioh: "Launch Sales King 25",
      loginLegend: "Sales King sign-in (administrator test)",
      companyLegend: "Production-company integration (administrator test)",
      companyTarget: "大光電機株式会社 2023年度 / DKD551-PC\\SORIMACHI2017 / yamamoto",
      companyAccountHelp: "Each operator enters their Sales King login password once in the registration tool. It is protected and saved; later integration needs no password entry. If the password changes in Sales King, register the new password again.",
      companyRegistrationGuide: "First registration and password update instructions",
      companyRegistrationStep1: "1. In Orders & Shipping, open Data Integration → Business Exchange, then press Register or update Sales King password.",
      companyRegistrationStep2: "2. Check the company, connection and Sales King ID in the dedicated window. Enter the new password twice and save. Input is masked. Existing registrations open in update mode.",
      companyRegistrationStep3: "3. After saving, integration needs no Sales King password entry. Re-registration updates the password used by D-CATS. Change the password in Sales King itself first.",
      companyRegistrationSafety: "Registration and updates require identity verification. Complete input within three minutes of ticket issuance. Check Sales King's state without resending an operation with an unknown result. Re-registration does not resume integration automatically.",
      companyLogin: "Sign in with saved Sales King password",
      companyCsvHelp: "Process the three categories separately. Put a CSV in the PC bridge inbox and select that same file. Format validation and import preparation are available; actual-company import and export are being prepared.",
      companyproducts: "Product ledger",
      companycustomers: "Customer ledger",
      companysales: "Sales",
      companyCsvFile: "CSV in bridge inbox",
      companyPrepare: "Validate CSV and prepare for import",
      companyExportPending: "Export from Sales King (in preparation)",
      companyIdle: "A company-specific account mapping, approved device and initial password registration are required.",
      companyWorking: "Verifying your identity, company and device before integration.",
      companyLoginVerified: "Verified yamamoto sign-in and the company/account mapping in the same Sales King process.",
      companyPrepared: "Prepared this category of CSV for import. No Sales King import has been performed.",
      companyUnverified: "The result could not be verified. Check settings and Sales King's state. If its password changed, use the first registration and password update instructions. Do not resend an operation with an unknown result.",
      salesLegend: "Development test sale import",
      salesHelp: "After verified sign-in, select the staged CSV. Imports one DEV-ORDER-001 row into the fixed synthetic company, with a fresh local backup, error check and readback.",
      salesFile: "Staged CSV filename", salesSubmit: "Import test sale once",
      salesIdle: "Select your approved device enrollment file and the staged CSV.",
      salesWorking: "Creating backup, checking, importing once and reading back. Leave Sales King untouched.",
      salesVerified: "Import and vendor readback verified for slip {slip}.",
      salesPresent: "Slip {slip} already contains the same data. No additional import was performed.",
      salesStopped: "Stopped ({code}). Do not resend this CSV; inspect the vendor screen and records.",
      salesUnknown: "Import outcome unknown. Do not resend this CSV; inspect the vendor screen and records.",
      salesInvalidFile: "Specify the staged hanbaioh-sales-test-9xxxxx-hash-55.csv filename.",
      loginHelp: "Select your device enrollment file above. Use an approved device and the test company. Stop if Sales King is open. Submit once; no automatic retry.",
      loginSubmit: "Sign in to test company once",
      loginIdle: "Available after login configuration and device approval are verified.",
      loginNeedDevice: "Select this administrator's device enrollment file. Re-enrollment or re-approval is not needed.",
      loginWorking: "Checking Sales King and submitting the approved sign-in once.",
      loginVerified: "Verified test-company sign-in and matching user/company before and after submission. No import performed.",
      loginUnavailable: "Sign-in configuration is incomplete, or the device/user assignment is disabled. Contact an administrator.",
      loginForbidden: "Administrator session could not be verified. Sign in to D-CATS again.",
      loginUnknown: "Sign-in outcome is unknown. Do not resend. Check the Sales King user and company on screen.",
      loginAlreadyRunning: "Sales King is already open. Do not start another sign-in. Check its current user and company.",
      loginNotInstalled: "Cannot verify Sales King 25 on this PC. Ask an administrator on a PC where it is installed.",
      loginTargetMismatch: "Stopped because the company, connection or screen could not be verified. Ask an administrator to check settings.",
      loginRefused1006: "Sales King refused sign-in (1006). Ask an administrator to check license slots and connection settings. No retry or user reset.",
      loginRefused: "Sales King refused sign-in. Ask an administrator to check the on-screen error. No retry.",
      bridgeSalesFile: "Sales CSV file name",
      bridgeCustomerFile: "Customer CSV file name",
      bridgePrepareSales: "Validate and stage sales CSV",
      bridgeStageTestSales: "Prepare test-company CSV",
      bridgePrepareCustomer: "Validate customer CSV for review",
      bridgeCost: "Additional charge: \u00a50 (D-CATS Windows integration)",
      bridgeIdle: "Not checked yet.",
      bridgeWorking: "Checking Windows integration.",
      bridgeSalesWorking: "Validating the sales CSV without changing the source file.",
      bridgeTestSalesWorking: "Checking test-only data and preparing a Sales King CSV.",
      bridgeCustomerWorking: "Validating the customer CSV without changing the source file.",
      bridgeFolderWorking: "Opening the fixed import-ready folder.",
      bridgeLaunchWorking: "Checking the Sales King 25 launch state.",
      bridgeSuccess: "Connected. The integration queue contains {count} items.",
      bridgeSalesPrepared: "Staged {rows} sales rows across {slips} slips with {warnings} warnings.",
      bridgeTestSalesStaged: "Prepared test-company CSV “{file}” for {company}. Confirm the company name and import it into Sales King manually.",
      bridgeTestSalesExisting: "The same test-company CSV is already ready. Use “{file}” and confirm the company name before manually importing it into Sales King.",
      bridgeCustomerPrepared: "Staged {rows} rows for {customers} customers with {warnings} warnings for review.",
      bridgeFolderOpened: "Opened the import-ready folder. Confirm the company name before importing into Sales King manually.",
      bridgeHanbaiohLaunched: "Launched Sales King 25. Confirm “D-CATS Integration Test (No Production Data)” before importing manually.",
      bridgeHanbaiohAlreadyRunning: "Sales King 25 is already running on this PC. No second sign-in will be attempted. Confirm the user name under Tools → Usage Status and the data name in the window title. If either differs from the assigned account, stop the import and contact an administrator.",
      bridgeHanbaiohAlreadyRunningBubble: "Sales King is running. Check the user and company data.",
      bridgeHanbaiohStateUnverified: "The Sales King 25 launch state could not be verified. Do not try another sign-in on this PC. Check the Sales King window, user, and data name. If uncertain, stop the import and contact an administrator.",
      bridgeHanbaiohStateUnverifiedBubble: "Sales King status is unknown. Do not try another sign-in.",
      bridgePreparedExisting: "This CSV is already staged. The existing queued item will be used.",
      bridgeInvalidFileName: "Enter only a CSV file name from the Windows inbox.",
      bridgeFileMissing: "The CSV was not found in the Windows inbox. Check its file name and location.",
      bridgeValidationFailed: "The CSV preflight found an item to fix: {detail}",
      bridgeUnavailable: "Windows integration could not start. Check the extension and integration app.",
      bridgeTimeout: "Windows integration did not respond. Please try again.",
      bridgeForbidden: "Sign in again as a system administrator and retry.",
      bridgeFailed: "Windows integration could not be checked. Please try again later.",
      enrollLegend: "Sales King pilot device request (admin)",
      enrollHelp: "Select only the public-key .enrollment.json file created on this PC. Do not submit a private key or password. Approval and Sales King sign-in remain unavailable.",
      enrollFile: "Device enrollment file",
      enrollSubmit: "Request pending review",
      enrollIdle: "No device request has been submitted.",
      enrollWorking: "Submitting the public key.",
      enrollInvalidFile: "Select this administrator's device enrollment file. Never select a private-key file.",
      enrollForbidden: "The administrator session could not be verified. Sign in again before requesting enrollment.",
      enrollUnavailable: "Device enrollment is currently disabled. Contact an administrator.",
      enrollAccepted: "Request pending review. Device ID: {device} / fingerprint: {fingerprint}. The device cannot be used until an administrator checks the fingerprint separately.",
      enrollUncertain: "The request result could not be verified. Do not resubmit. Ask an administrator to check the device ID and fingerprint.",
      reviewLegend: "Sales King pilot device approval (admin)",
      reviewHelp: "Select the public-key file above to display the device ID and fingerprint. Compare them with the PC key and production request through a separate channel before approval. Approval does not enable Sales King sign-in.",
      reviewConfirm: "I compared the device ID, owner and fingerprint through a separate channel",
      reviewSubmit: "Approve this device",
      reviewIdle: "Select the public-key file above.",
      reviewReady: "Review device {device} / fingerprint {fingerprint}",
      reviewInvalidFile: "Select this administrator's public-key file.",
      reviewWorking: "Approving the device with an audit event.",
      reviewForbidden: "The administrator session could not be verified. Ask an administrator to check the result.",
      reviewUnavailable: "Device approval is currently disabled. Contact an administrator.",
      reviewConflict: "The request state or fingerprint did not match. Do not resubmit; ask an administrator to check.",
      reviewApproved: "Device {device} was approved. Sales King sign-in remains disabled.",
      reviewUncertain: "The approval result could not be verified. Do not resubmit; ask an administrator to check the device and audit event.",
      backupLegend: "Backup password enrollment (administrator)",
      backupHelp: "Select the approved device public-key file and open the local enrollment tool first. Issue and copy a ticket, then paste it into that tool and enter the password within 60 seconds. Do not enter the password here.",
      backupIssue: "Issue enrollment ticket",
      backupCopy: "Copy enrollment ticket",
      backupTicket: "Enrollment ticket valid for 60 seconds",
      backupIdle: "No ticket issued yet. Prepare the approved device public-key file and the local enrollment tool.",
      backupWorking: "Checking the approved device.",
      backupReady: "Ticket issued. Paste it into the local enrollment tool.",
      backupCopied: "Ticket copied. Paste it into the local enrollment tool.",
      backupExpired: "The ticket expired. Open the local tool before issuing another ticket.",
      backupUnavailable: "Password enrollment is unavailable. Contact an administrator.",
      backupForbidden: "Sign in as an administrator and select the approved device file.",
      backupCopyFailed: "Copy failed. Select the ticket and copy it manually."
    },
    zh: {
      businessTitle: "販売王测试执行",
      businessOffered: "可以执行此测试。回复“执行”开始，或回复“取消”。",
      businessRunning: "正在操作販売王，请稍候。",
      businessCompleted: "核对完成：已从販売王导出1张测试凭证，并与原CSV核对一致。",
      businessUnknown: "需要确认结果。请勿再次导入，请请求核对测试结果。",
      businessStopped: "已停止，尚未确认完成。请检查测试连接设置。",
      businessCancelled: "已取消。若已开始导入，仍需核对结果。",
      businessLogin: "自动登录",
      businessPreflight: "确认对象",
      businessTransfer: "备份、导入、导出及内容核对",
      businessSetup: "请先在礼宾设置中登记测试设备，并指定已准备好的测试CSV。",
      rootLabel: "D-CATS礼宾助手",
      stateWorking: "正在处理，请稍候。",
      stateWaiting: "正在等待您的确认。",
      stateReview: "正在确认内容。",
      stateFailed: "处理未成功，我会再次确认。",
      stateSuccess: "已完成。",
      stateGreeting: "随时为您提供帮助。",
      launcher: "礼宾助手",
      settingsTitle: "礼宾助手设置",
      closeSettings: "关闭设置",
      questionTitle: "向{name}提问",
      answerTitle: "{name}的回答",
      answeredQuestion: "查看本次问题",
      answerOnly: "仅看回答",
      showQuestion: "提问栏",
      moveQuestion: "拖动标题或使用方向键移动。按Home键返回角色旁边。",
      closeQuestion: "关闭提问窗口",
      chooseCharacter: "选择礼宾助手（仅显示一位）",
      suzuto: "Suzuto",
      rinna: "Rinna",
      motionLegend: "移动方式",
      modeActive: "活跃移动",
      modeHorizontal: "仅横向移动",
      modeVertical: "仅纵向移动",
      modeFixed: "固定位置",
      modeOff: "隐藏",
      help: "仅加载所选的一位礼宾助手。“活跃移动”会避开操作控件；“仅横向移动”和“仅纵向移动”限制为一个方向。“固定位置”不会跟随鼠标，而会在放置的位置挥手、鞠躬并展示其他动作。在电脑版销售管理中，所有模式都限制在左侧搜索结果的专用区域内。操作系统启用减少动态效果时也会停止移动。",
      openSettings: "打开{name}的设置",
      openQuestion: "向{name}提问",
      launcherOff: "显示礼宾助手",
      switched: "已切换为{name}。",
      activeMessage: "我会积极为您引导。",
      horizontalMessage: "我会横向移动为您引导。",
      verticalMessage: "我会纵向移动为您引导。",
      fixedMessage: "我会坐在服务台为您提供接待。",
      floatingLegend: "屏幕外显示",
      floatingOpen: "在置顶小窗中显示",
      floatingReturn: "返回D-CATS画面",
      floatingHelp: "D-CATS保持打开期间，小窗会始终置顶显示。您可以将小窗移动到喜欢的位置。",
      floatingCost: "额外费用：0日元（浏览器标准功能）",
      floatingUnsupported: "当前浏览器不支持悬浮显示。",
      floatingOpening: "正在打开悬浮窗口。",
      floatingActive: "正在置顶小窗中显示。",
      floatingFailed: "无法打开悬浮窗口。请确认浏览器设置。",
      aiLegend: "咨询礼宾助手（管理员测试）",
      aiHelp: "在同一栏输入使用问题、遇到的问题或改进建议。系统会回答或准备请求供您确认。不会自动跳转或修改业务数据。",
      aiQuestionLabel: "咨询内容",
      aiPlaceholder: "示例：如何确认订单？／搜索按钮无反应／希望保存搜索条件",
      aiAsk: "发送",
      aiPrivacy: "发送的正文、图片、AI回答及错误会保存为仅管理员可查看的咨询日志，不保存未发送草稿。发送前请检查内容，勿包含客户或订单信息、价格、个人信息、密码或API密钥。提交时向OpenAI发送问题、语言、页面名称、所选图片及服务器确认的权限与订单录入可用状态。",
      aiLogUnavailable: "无法保存咨询日志，已停止发送至AI。请稍后确认。",
      aiMessagePending: "该咨询正在处理或结果未确定，请查看管理员咨询日志。不会自动重新发送。",
      aiImage: "添加图片（可选，1张）",
      aiImageHint: "选择问题栏或此处，按Ctrl+V／⌘V粘贴图片。支持PNG、JPEG、WebP，10MB以内。发送前可以确认或移除。",
      aiImageRemove: "移除图片",
      aiImageReading: "正在检查图片。",
      aiImageInvalid: "请选择1张10MB以内的PNG、JPEG或WebP图片。",
      aiImageLarge: "图片过大，请缩小截图范围。",
      aiTokenTitle: "Token计量表（最近的问题）",
      aiTokenTotal: "{total} tokens",
      aiTokenParts: "输入 {input} ／ 输出 {output}",
      aiTokenHint: "最近问题的API返回token明细，不代表账户余额或剩余额度。",
      aiTokenUnknown: "无法取得token数量。",
      aiIdle: "尚未提问。",
      aiFollowup: "继续提问",
      aiNewQuestion: "新问题",
      aiHistory: "之前的对话",
      aiHistoryQuestion: "问题",
      aiHistoryAnswer: "回答",
      aiConversationHint: "追问也会发送最近的对话文字，不包含之前的图片。关闭窗口后会开始新对话。",
      aiWorking: "正在确认回答。",
      aiDone: "回答",
      aiInvalidQuestion: "请输入1至800个字符的问题。",
      aiNotConfigured: "AI管理员设置尚未完成。请联系系统管理员。",
      aiConfigurationInvalid: "请检查AI管理员设置。",
      aiForbidden: "请以系统管理员身份重新登录后再试。",
      aiRateLimited: "AI当前繁忙，请稍后重试。",
      aiProviderFailed: "无法从AI取得回答，请稍后重试。",
      aiFailed: "无法连接AI，请稍后重试。",
      aiGuide: "建议画面：{screen} — {reason}",
      aiScreenOpen: "打开{screen}",
      aiScreenOpening: "正在检查页面和权限…",
      aiScreenOpened: "已在D-CATS主窗口中打开页面。",
      aiScreenDraft: "为保护输入、选择或正在处理的工作，已停止跳转。请保存或完成工作，返回菜单后再打开。",
      aiScreenUnavailable: "当前无法打开此页面。请检查权限、功能状态及所选商品或客户。",
      aiScreenStale: "页面或登录状态已更改，已停止跳转。请从当前页面重新咨询。",
      aiTestOrderNote: "打开D-CATS开发测试客户的订单录入画面，此时尚未登记。请选择商品、数量等，确认价格和库存后再登记。测试订单在登记时也会预留实际生产库存。如有已保存的测试购物车，请同时确认内容。",
      aiTestOrderOpen: "打开测试订单录入（尚未登记）",
      aiTestOrderOpening: "正在确认权限和测试客户…",
      aiTestOrderCartBusy: "已有录入中的购物车或正在登记的订单。请先确认并完成现有操作后再试，原有内容未更改。",
      aiTestOrderFailed: "无法确认订单权限、功能设置或测试客户，未打开录入画面。请重新提问或检查订单与发货管理设置。",
      aiTestOrderOpened: "已打开测试订单录入画面，尚未登记订单。",
      bridgeLegend: "Windows业务联动（管理员测试）",
      bridgeCheck: "检查Windows联动",
      bridgeHelp: "可检查队列、预检CSV、打开固定文件夹和启动销售王25。已批准设备可使用下方管理员测试登录。设备申请本身不会启用登录或CSV导入。",
      bridgeInboxHelp: "请将CSV放入Windows收件文件夹，并只输入文件名。文件夹：%LOCALAPPDATA%\\D-CATS\\HanbaiOhBridge\\inbox",
      bridgeDesktopHelp: "确认设备和登录后，可使用下方的开发测试销售导入。",
      bridgeOpenTestFolder: "打开待导入文件夹",
      bridgeLaunchHanbaioh: "启动销售王25",
      loginLegend: "销售王登录（管理员测试）",
      companyLegend: "正式公司销售王联动（管理员测试）",
      companyTarget: "大光電機株式会社 2023年度 / DKD551-PC\\SORIMACHI2017 / yamamoto",
      companyAccountHelp: "每位负责人首次在专用登记工具中输入销售王登录密码，保护并保存。登记后的联动无需再次输入。如果在销售王中更改了密码，请重新登记新密码。",
      companyRegistrationGuide: "首次登记和密码重新登记步骤",
      companyRegistrationStep1: "1. 在订单・发货管理中打开「数据联动」→「业务协作」，点击「登记・重新登记销售王密码」。",
      companyRegistrationStep2: "2. 确认专用窗口中的公司、连接和销售王ID，输入两次新密码后保存。输入不显示。已登记时显示重新登记画面。",
      companyRegistrationStep3: "3. 保存后的联动无需输入销售王密码。重新登记更新D-CATS使用的保存密码。销售王本身的密码请先在销售王中更改。",
      companyRegistrationSafety: "首次及重新登记均需本人验证，请在登记券签发后三分钟内完成。结果不明时先确认销售王状态，不要重新发送。重新登记不会自动恢复联动。",
      companyLogin: "使用已保存的密码登录销售王",
      companyCsvHelp: "三类数据分别处理。请将CSV放入本机联动接收文件夹，并选择同一文件。目前支持格式检查和导入准备，正式公司的导入及导出正在准备中。",
      companyproducts: "商品台账",
      companycustomers: "客户台账",
      companysales: "销售",
      companyCsvFile: "接收文件夹中的CSV",
      companyPrepare: "检查CSV并等待导入",
      companyExportPending: "从销售王导出（准备中）",
      companyIdle: "需要公司对应的账户绑定、批准设备和首次密码登记。",
      companyWorking: "正在核实本人、公司和设备并执行联动。",
      companyLoginVerified: "已确认yamamoto登录及同一销售王进程的公司和本人绑定。",
      companyPrepared: "已为此类CSV完成导入准备，尚未导入销售王。",
      companyUnverified: "无法确认联动结果，请检查设置和销售王状态。如果销售王密码已更改，可查看首次登记和密码重新登记步骤。不要重发结果不明的操作。",
      salesLegend: "开发测试销售导入",
      salesHelp: "确认登录后，指定已准备的CSV。仅向固定测试公司导入DEV-ORDER-001的一行，并自动执行本地备份、检查和回读。",
      salesFile: "已准备的CSV文件名", salesSubmit: "单次导入测试销售",
      salesIdle: "请选择已批准的设备申请文件和已准备的CSV。",
      salesWorking: "正在备份、检查、单次导入和回读。请勿操作销售王。",
      salesVerified: "已确认凭证 {slip} 的导入及回读。",
      salesPresent: "凭证 {slip} 已存在且内容一致，未再次导入。",
      salesStopped: "已停止（{code}）。请勿重发CSV，请核对销售王画面和记录。",
      salesUnknown: "无法确认导入结果。请勿重发CSV，请核对销售王画面和记录。",
      salesInvalidFile: "请指定已准备的 hanbaioh-sales-test-9xxxxx-hash-55.csv 文件名。",
      loginHelp: "请在上方选择本人的设备申请文件，使用已批准设备及测试公司。销售王已打开时停止。仅提交一次，不自动重试。",
      loginSubmit: "登录测试公司一次",
      loginIdle: "登录配置与设备批准确认后可用。",
      loginNeedDevice: "请选择本管理员的设备申请文件，无需重新申请或批准。",
      loginWorking: "正在确认销售王状态并仅提交一次已批准的登录。",
      loginVerified: "已确认测试公司登录，以及提交前后的用户和公司一致。未执行导入。",
      loginUnavailable: "登录配置未完成，或设备、用户分配已禁用。请联系管理员。",
      loginForbidden: "无法确认管理员会话，请重新登录D-CATS。",
      loginUnknown: "无法确认登录结果。请勿重新提交，确认销售王画面中的用户及公司。",
      loginAlreadyRunning: "销售王已打开。请勿再次登录，确认当前用户及公司。",
      loginNotInstalled: "无法确认本机的销售王25，请在已安装的电脑上联系管理员。",
      loginTargetMismatch: "因无法确认公司、连接或画面而停止，请管理员确认设置。",
      loginRefused1006: "销售王拒绝登录（1006），请管理员确认许可名额及连接设置。不会重试或初始化用户信息。",
      loginRefused: "销售王未接受登录，请管理员确认画面错误。不会重试。",
      bridgeSalesFile: "销售CSV文件名",
      bridgeCustomerFile: "客户CSV文件名",
      bridgePrepareSales: "检查销售CSV并等待",
      bridgeStageTestSales: "准备测试公司专用CSV",
      bridgePrepareCustomer: "检查客户CSV并等待确认",
      bridgeCost: "额外费用：0日元（D-CATS Windows联动功能）",
      bridgeIdle: "尚未检查。",
      bridgeWorking: "正在检查Windows联动。",
      bridgeSalesWorking: "正在检查销售CSV，不会更改原文件。",
      bridgeTestSalesWorking: "正在确认测试专用数据并准备销售王CSV。",
      bridgeCustomerWorking: "正在检查客户CSV，不会更改原文件。",
      bridgeFolderWorking: "正在打开固定的待导入文件夹。",
      bridgeLaunchWorking: "正在确认销售王25的启动状态。",
      bridgeSuccess: "连接成功。联动队列中有{count}项。",
      bridgeSalesPrepared: "已将{rows}行、{slips}张单据的销售CSV加入等待队列，警告{warnings}项。",
      bridgeTestSalesStaged: "已为{company}准备测试公司专用CSV“{file}”。请确认公司名称后手动导入销售王。",
      bridgeTestSalesExisting: "相同的测试公司专用CSV已准备完成，请使用“{file}”。确认公司名称后再手动导入销售王。",
      bridgeCustomerPrepared: "已将{rows}行、{customers}个客户的CSV加入确认等待，警告{warnings}项。",
      bridgeFolderOpened: "已打开待导入文件夹。请确认公司名称后再手动导入销售王。",
      bridgeHanbaiohLaunched: "已启动销售王25。请确认“D-CATS联动测试（禁止使用实际数据）”后再手动导入。",
      bridgeHanbaiohAlreadyRunning: "销售王25已在此电脑运行，不会再次登录。请在“工具→使用状况”确认用户名，并在窗口标题确认数据名称；若与分配的信息不符，请停止导入并联系管理员。",
      bridgeHanbaiohAlreadyRunningBubble: "销售王已在运行，请确认用户和公司数据。",
      bridgeHanbaiohStateUnverified: "无法确认销售王25的启动状态。请勿在此电脑再次登录；先确认销售王窗口、用户名和数据名称。如仍无法确认，请停止导入并联系管理员。",
      bridgeHanbaiohStateUnverifiedBubble: "销售王状态不明，请勿再次登录。",
      bridgePreparedExisting: "相同CSV已准备完成，将使用现有等待数据。",
      bridgeInvalidFileName: "请只输入Windows收件文件夹中的CSV文件名。",
      bridgeFileMissing: "Windows收件文件夹中未找到CSV，请检查文件名和保存位置。",
      bridgeValidationFailed: "CSV预检发现需要修正的项目：{detail}",
      bridgeUnavailable: "无法启动Windows联动。请检查扩展程序和联动应用。",
      bridgeTimeout: "Windows联动没有响应，请重试。",
      bridgeForbidden: "请以系统管理员身份重新登录后再试。",
      bridgeFailed: "无法检查Windows联动，请稍后重试。",
      enrollLegend: "销售王试点设备申请（管理员）",
      enrollHelp: "仅选择在此电脑创建的公钥 .enrollment.json 文件。不要提交私钥或密码。申请后仍不能批准设备或登录销售王。",
      enrollFile: "设备申请文件",
      enrollSubmit: "提交待审核申请",
      enrollIdle: "尚未提交设备申请。",
      enrollWorking: "正在提交公钥。",
      enrollInvalidFile: "请选择此管理员的设备申请文件，切勿选择私钥文件。",
      enrollForbidden: "无法确认管理员会话，请重新登录后再申请。",
      enrollUnavailable: "设备申请功能当前未启用，请联系管理员。",
      enrollAccepted: "申请已进入待审核状态。设备ID：{device}／指纹：{fingerprint}。管理员通过其他渠道核对指纹前无法使用。",
      enrollUncertain: "无法确认申请结果。请勿重复提交，请管理员核对设备ID、指纹和注册状态。",
      reviewLegend: "销售王试点设备批准（管理员）",
      reviewHelp: "选择上方公钥文件以显示设备ID和指纹。请先通过其他渠道核对电脑密钥和正式申请。批准后仍不能登录销售王。",
      reviewConfirm: "已通过其他渠道核对设备ID、所属用户和指纹",
      reviewSubmit: "批准此设备",
      reviewIdle: "请先选择上方公钥文件。",
      reviewReady: "核对设备 {device}／指纹 {fingerprint}",
      reviewInvalidFile: "请选择此管理员的公钥文件。",
      reviewWorking: "正在生成审核记录并批准设备。",
      reviewForbidden: "无法确认管理员会话，请管理员核对处理结果。",
      reviewUnavailable: "设备批准功能当前未启用，请联系管理员。",
      reviewConflict: "申请状态或指纹不一致。请勿重复提交，请管理员核对。",
      reviewApproved: "设备 {device} 已批准，销售王登录仍未启用。",
      reviewUncertain: "无法确认批准结果。请勿重复提交，请管理员核对设备状态和审核记录。",
      backupLegend: "备份密码登记（管理员）",
      backupHelp: "选择已批准设备的公钥文件，先打开此电脑的登记工具。签发并复制登记券，在60秒内粘贴到该工具并输入密码。请勿在本页面输入密码。",
      backupIssue: "签发登记券",
      backupCopy: "复制登记券",
      backupTicket: "有效期60秒的登记券",
      backupIdle: "尚未签发登记券。请准备已批准设备的公钥文件和此电脑的登记工具。",
      backupWorking: "正在核对已批准的设备。",
      backupReady: "登记券已签发。请粘贴到此电脑的登记工具。",
      backupCopied: "登记券已复制。请粘贴到此电脑的登记工具。",
      backupExpired: "登记券已过期。请先打开登记工具再重新签发。",
      backupUnavailable: "暂时无法登记密码。请联系管理员。",
      backupForbidden: "请以管理员身份重新登录并选择已批准设备的文件。",
      backupCopyFailed: "复制失败。请选中登记券后手动复制。"
    }
  };
  var STATE_MESSAGE_KEYS = {
    working: "stateWorking",
    waiting: "stateWaiting",
    review: "stateReview",
    failed: "stateFailed",
    success: "stateSuccess",
    greeting: "stateGreeting"
  };

  var root;
  var mover;
  var sprite;
  var hitTarget;
  var bubble;
  var launcher;
  var launcherLabel;
  var panel;
  var panelHead;
  var panelTitle;
  var panelBody;
  var panelClose;
  var panelAnswerToggle, questionAnswerOnly = false;
  var questionTail;
  var questionPanelAnimation = null, questionTailAnimation = null;
  var questionMeasureKey = "", questionPanelLayoutKey = "", questionTailLayoutKey = "";
  var questionPosition = null, questionDragState = null;
  var floatingButton;
  var floatingStatus;
  var aiCard;
  var aiQuestionInput;
  var aiCharCounter;
  var aiAskButton;
  var aiStatus;
  var aiAnsweredQuestion, aiAnsweredQuestionText;
  var aiAnswer;
  var aiGuide;
  var aiScreenButton, aiScreenProposal = null, aiScreenPending = false;
  var aiUsage;
  var aiConversation = [], aiHistory, aiHistoryBody, aiHistoryKey = "";
  var aiFollowupButton, aiNewQuestionButton, aiLastQuestion = "", aiLastImage = "";
  var aiOrderAction, aiOrderNote, aiOrderButton, aiOrderProposal = null, aiOrderPending = false;
  var aiImageFile, aiImagePreview, aiImageRemove;
  var aiImageData = "", aiImageToken = 0, aiImagePending = false, aiLastUsage = null;
  var salesDock = null;
  var requestUi;
  var bridgeCard;
  var bridgeButton;
  var bridgeSalesFileInput;
  var companyLoginButton, companyStatus, companyRows = [];
  var companyPending = false, companyToken = 0, companyStatusKey = "companyIdle";
  var bridgeCustomerFileInput;
  var bridgeSalesButton;
  var bridgeTestSalesButton;
  var bridgeCustomerButton;
  var bridgeFolderButton;
  var bridgeLaunchButton;
  var loginButton;
  var salesButton;
  var salesFileInput;
  var salesStatus;
  var salesPending = false;
  var salesToken = 0;
  var salesStatusState = { key: "salesIdle", values: null };
  var loginStatus;
  var loginStatusKey = "loginIdle";
  var loginAttempted = false;
  var loginPending = false;
  var loginToken = 0;
  var loginOwner = null;
  var bridgeStatus;
  var enrollFileInput;
  var enrollButton;
  var enrollStatus;
  var reviewConfirmInput;
  var reviewButton;
  var reviewStatus;
  var backupIssueButton;
  var backupCopyButton;
  var backupTicketInput;
  var backupStatus;
  var conciergeHelp;
  var characterButtons = [];
  var modeButtons = [];
  var movementAnimation = null;
  var spriteAnimation = null;
  var sequenceToken = 0;
  var activityTimer = null;
  var bubbleTimer = null;
  var pointerFrameRequest = null;
  var layoutFrameRequest = null;
  var layoutFrameWindow = null;
  var currentVisualKey = "";
  var panelReturnFocus = null;
  var position = { x: 18, y: 120 };
  var pointer = { x: 0, y: 0, at: 0 };
  var settingsOwner = "";
  var settings = readSettings("");
  var languageObserver = null;
  var reduceMotionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var visible = false;
  var panelOpen = false;
  var panelView = "settings";
  var floatingWindow = null;
  var floatingRequestPending = false;
  var businessFlow = null, businessPending = false, lastPilotLoginReceipt = null, businessStatus = null, businessStatusBody = null;
  var aiRequestPending = false;
  var aiRequestToken = 0;
  var aiStatusState = "aiIdle";
  var bridgeRequestPending = false;
  var bridgeRequestToken = 0;
  var bridgeStatusState = { key: "bridgeIdle", values: null };
  var enrollmentStatusState = { key: "enrollIdle", values: null };
  var enrollmentPending = false;
  var enrollmentAttempted = false;
  var enrollmentToken = 0;
  var reviewStatusState = { key: "reviewIdle", values: null };
  var reviewPreviewRecord = null;
  var reviewPreviewToken = 0;
  var reviewPending = false;
  var reviewAttempted = false;
  var reviewToken = 0;
  var backupToken = 0;
  var backupPending = false;
  var backupTicket = "";
  var backupTicketActor = "";
  var backupExpiresAt = 0;
  var backupExpiryTimer = null;
  var backupStatusKey = "backupIdle";
  var externalStateUntil = 0;
  var lastInteractionAt = 0;
  var stopGestureIndex = 0;
  var fixedActivityIndex = 0;
  var dragState = null;
  var suppressHitTargetClickUntil = 0;

  function activeLanguage() {
    var lang = String(document.documentElement.lang || "ja").toLowerCase();
    if (lang.indexOf("zh") === 0) return "zh";
    if (lang.indexOf("en") === 0) return "en";
    return "ja";
  }

  function copy(key, values) {
    var dictionary = COPY[activeLanguage()] || COPY.ja;
    var text = dictionary[key] || COPY.ja[key] || key;
    Object.keys(values || {}).forEach(function (name) {
      text = text.split("{" + name + "}").join(String(values[name]));
    });
    return text;
  }

  function petName(character) {
    return copy((PETS[character] || PETS.suzuto).copyKey);
  }

  function currentSettingsOwner() {
    var user = window.currentUser;
    return user && user.id ? String(user.id) : "";
  }

  function isSystemAdminSession() {
    var access = window.DcatsAccess;
    if (!window.currentUser || !access || typeof access.isSystemAdmin !== "function") return false;
    try {
      return !!access.isSystemAdmin();
    } catch (error) {
      return false;
    }
  }

  function readSettings(owner) {
    var value = { character: "suzuto", mode: "active" };
    if (!owner) return value;
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_KEY_PREFIX + owner) || "null");
      if (saved && PETS[saved.character]) value.character = saved.character;
      if (saved && saved.mode === "calm") value.mode = "fixed";
      if (saved && MODES[saved.mode]) value.mode = saved.mode;
    } catch (error) {
      // A private browsing policy may disable storage; defaults remain usable.
    }
    return value;
  }

  function saveSettings() {
    if (!settingsOwner) return;
    try {
      localStorage.setItem(STORAGE_KEY_PREFIX + settingsOwner, JSON.stringify(settings));
    } catch (error) {
      // The concierge remains session-usable when persistence is unavailable.
    }
  }

  function syncSettingsOwner() {
    var owner = currentSettingsOwner();
    if (owner === settingsOwner) return;
    clearQuestionPlacement();
    clearAiConversation();
    clearBackupEnrollment();
    aiRequestToken += 1;
    aiRequestPending = false;
    aiStatusState = "aiIdle";
    if (aiQuestionInput) aiQuestionInput.value = "";
    clearAiImage();
    clearAiResult();
    if (requestUi) { requestUi.destroy(); requestUi = null; }
    settingsOwner = owner;
    settings = readSettings(owner);
    if (root) applySettings();
  }

  function createElement(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  }

  function createCopyElement(tag, className, copyKey) {
    var element = createElement(tag, className, copy(copyKey));
    element.dataset.conciergeCopy = copyKey;
    return element;
  }

  function createChoice(copyKey, value, group) {
    var button = createCopyElement("button", "dcats-concierge-choice", copyKey);
    button.type = "button";
    button.dataset.value = value;
    button.dataset.group = group;
    button.setAttribute("aria-pressed", "false");
    return button;
  }

  function buildUi() {
    root = createElement("section", "dcats-concierge");
    root.id = "dcats-concierge";
    root.hidden = true;
    root.setAttribute("aria-label", copy("rootLabel"));

    mover = createElement("div", "dcats-concierge-mover");
    sprite = createElement("div", "dcats-concierge-sprite");
    sprite.setAttribute("aria-hidden", "true");
    hitTarget = createElement("button", "dcats-concierge-hit-target");
    hitTarget.type = "button";
    hitTarget.setAttribute("aria-haspopup", "dialog");
    hitTarget.setAttribute("aria-expanded", "false");
    hitTarget.setAttribute("aria-controls", "dcats-concierge-panel");
    bubble = createElement("div", "dcats-concierge-bubble");
    bubble.setAttribute("role", "status");
    bubble.setAttribute("aria-live", "polite");
    mover.appendChild(sprite);
    mover.appendChild(hitTarget);
    mover.appendChild(bubble);

    launcher = createElement("button", "dcats-concierge-launcher");
    launcher.type = "button";
    launcher.setAttribute("aria-haspopup", "dialog");
    launcher.setAttribute("aria-expanded", "false");
    launcher.setAttribute("aria-controls", "dcats-concierge-panel");
    var launcherIcon = createElement("span", "dcats-concierge-launcher-icon", "♢");
    launcherIcon.setAttribute("aria-hidden", "true");
    launcherLabel = createCopyElement("span", "dcats-concierge-launcher-label", "launcher");
    launcher.appendChild(launcherIcon);
    launcher.appendChild(launcherLabel);

    panel = createElement("section", "dcats-concierge-panel");
    panel.id = "dcats-concierge-panel";
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "false");
    panel.setAttribute("aria-labelledby", "dcats-concierge-title");

    panelHead = createElement("div", "dcats-concierge-panel-head");
    panelHead.setAttribute("role", "group");
    panelHead.addEventListener("pointerdown", onQuestionPointerDown);
    panelHead.addEventListener("lostpointercapture", onQuestionPointerEnd);
    panelHead.addEventListener("keydown", onQuestionMoveKeyDown);
    var headingWrap = createElement("div");
    headingWrap.appendChild(createElement("span", "dcats-concierge-panel-kicker", "D-CATS OFFICIAL CONCIERGE"));
    panelTitle = createCopyElement("h2", "", "settingsTitle");
    panelTitle.id = "dcats-concierge-title";
    headingWrap.appendChild(panelTitle);
    panelClose = createElement("button", "dcats-concierge-panel-close", "×");
    panelClose.type = "button";
    panelClose.setAttribute("aria-label", copy("closeSettings"));
    panelAnswerToggle = createElement("button", "dcats-concierge-panel-answer-toggle");
    panelAnswerToggle.type = "button";
    panelAnswerToggle.hidden = true;
    panelAnswerToggle.addEventListener("click", function () {
      if (!panelAnswerToggle.disabled && isSystemAdminSession()) setQuestionAnswerOnly(!questionAnswerOnly);
    });
    panelHead.appendChild(headingWrap);
    panelHead.appendChild(panelAnswerToggle);
    panelHead.appendChild(panelClose);

    panelBody = createElement("div", "dcats-concierge-panel-body");
    var characterField = createElement("fieldset", "dcats-concierge-fieldset");
    characterField.appendChild(createCopyElement("legend", "", "chooseCharacter"));
    var characterGrid = createElement("div", "dcats-concierge-choice-grid");
    characterButtons = [createChoice("suzuto", "suzuto", "character"), createChoice("rinna", "rinna", "character")];
    characterButtons.forEach(function (button) { characterGrid.appendChild(button); });
    characterField.appendChild(characterGrid);

    var modeField = createElement("fieldset", "dcats-concierge-fieldset");
    modeField.appendChild(createCopyElement("legend", "", "motionLegend"));
    var modeGrid = createElement("div", "dcats-concierge-choice-grid dcats-concierge-mode-grid");
    modeButtons = [
      createChoice("modeActive", "active", "mode"),
      createChoice("modeHorizontal", "horizontal", "mode"),
      createChoice("modeVertical", "vertical", "mode"),
      createChoice("modeFixed", "fixed", "mode"),
      createChoice("modeOff", "off", "mode")
    ];
    modeButtons.forEach(function (button) { modeGrid.appendChild(button); });
    modeField.appendChild(modeGrid);

    var floatingCard = createElement("section", "dcats-concierge-floating-card");
    floatingCard.setAttribute("aria-labelledby", "dcats-concierge-floating-title");
    var floatingTitle = createCopyElement("h3", "dcats-concierge-floating-title", "floatingLegend");
    floatingTitle.id = "dcats-concierge-floating-title";
    floatingButton = createElement("button", "dcats-concierge-floating-button");
    floatingButton.type = "button";
    floatingButton.setAttribute("aria-describedby", "dcats-concierge-floating-help dcats-concierge-floating-cost dcats-concierge-floating-status");
    var floatingHelp = createCopyElement("p", "dcats-concierge-floating-help", "floatingHelp");
    floatingHelp.id = "dcats-concierge-floating-help";
    var floatingCost = createCopyElement("p", "dcats-concierge-floating-cost", "floatingCost");
    floatingCost.id = "dcats-concierge-floating-cost";
    floatingStatus = createElement("p", "dcats-concierge-floating-status");
    floatingStatus.id = "dcats-concierge-floating-status";
    floatingStatus.setAttribute("role", "status");
    floatingStatus.setAttribute("aria-live", "polite");
    floatingCard.appendChild(floatingTitle);
    floatingCard.appendChild(floatingButton);
    floatingCard.appendChild(floatingHelp);
    floatingCard.appendChild(floatingCost);
    floatingCard.appendChild(floatingStatus);

    aiCard = createElement("section", "dcats-concierge-ai-card");
    aiCard.setAttribute("aria-labelledby", "dcats-concierge-ai-title");
    var aiTitle = createCopyElement("h3", "dcats-concierge-ai-title", "aiLegend");
    aiTitle.id = "dcats-concierge-ai-title";
    var aiHelp = createCopyElement("p", "dcats-concierge-ai-help", "aiHelp");
    aiHelp.id = "dcats-concierge-ai-help";
    var aiQuestionLabel = createCopyElement("label", "dcats-concierge-ai-label", "aiQuestionLabel");
    aiQuestionLabel.setAttribute("for", "dcats-concierge-ai-question");
    aiQuestionInput = createElement("textarea", "dcats-concierge-ai-question");
    aiQuestionInput.id = "dcats-concierge-ai-question";
    aiQuestionInput.maxLength = 800;
    aiQuestionInput.rows = 4;
    aiQuestionInput.setAttribute("autocomplete", "off");
    aiQuestionInput.setAttribute("aria-describedby", "dcats-concierge-ai-help dcats-concierge-ai-privacy dcats-concierge-ai-image-hint");
    aiCharCounter = createElement("span", "dcats-concierge-ai-char-counter", "0 / 800");
    aiCharCounter.setAttribute("aria-live", "off");
    aiQuestionInput.addEventListener("input", function () {
      if (aiCharCounter) aiCharCounter.textContent = aiQuestionInput.value.length + " / 800";
    });
    aiAskButton = createCopyElement("button", "dcats-concierge-ai-button", "aiAsk");
    aiAskButton.type = "button";
    aiAskButton.setAttribute("aria-describedby", "dcats-concierge-ai-help dcats-concierge-ai-privacy dcats-concierge-ai-status");
    aiHistory = createElement("details", "dcats-concierge-ai-history");
    aiHistory.hidden = true;
    aiHistory.appendChild(createCopyElement("summary", "", "aiHistory"));
    aiHistoryBody = createElement("div");
    aiHistory.appendChild(aiHistoryBody);
    aiFollowupButton = createCopyElement("button", "dcats-concierge-ai-secondary", "aiFollowup");
    aiFollowupButton.type = "button";
    aiFollowupButton.hidden = true;
    aiFollowupButton.addEventListener("click", function () {
      if (aiFollowupButton.disabled || !isSystemAdminSession()) return;
      setQuestionAnswerOnly(false);
      if (aiQuestionInput.value.trim() === aiLastQuestion) aiQuestionInput.value = "";
      if (aiImageData === aiLastImage) clearAiImage();
      aiQuestionInput.focus();
    });
    aiNewQuestionButton = createCopyElement("button", "dcats-concierge-ai-secondary", "aiNewQuestion");
    aiNewQuestionButton.type = "button";
    aiNewQuestionButton.hidden = true;
    aiNewQuestionButton.addEventListener("click", function () {
      if (aiNewQuestionButton.disabled || !isSystemAdminSession()) return;
      resetAiQuestion();
      aiQuestionInput.focus();
    });
    var aiPrivacy = createCopyElement("p", "dcats-concierge-ai-privacy", "aiPrivacy");
    aiPrivacy.id = "dcats-concierge-ai-privacy";
    aiImageFile = createElement("input", "dcats-concierge-ai-image-file");
    aiImageFile.id = "dcats-concierge-ai-image-file";
    aiImageFile.type = "file";
    aiImageFile.accept = "image/png,image/jpeg,image/webp";
    var aiImageLabel = createCopyElement("label", "dcats-concierge-ai-label", "aiImage");
    aiImageLabel.setAttribute("for", aiImageFile.id);
    var aiImageHint = createCopyElement("p", "dcats-concierge-image-paste", "aiImageHint");
    aiImageHint.id = "dcats-concierge-ai-image-hint";
    aiImageHint.setAttribute("tabindex", "0");
    aiImageFile.setAttribute("aria-describedby", aiImageHint.id);
    aiImagePreview = createElement("img", "dcats-concierge-image-preview");
    aiImagePreview.hidden = true;
    aiImageRemove = createCopyElement("button", "dcats-concierge-image-remove", "aiImageRemove");
    aiImageRemove.type = "button";
    aiImageRemove.hidden = true;
    aiImageFile.addEventListener("change", function () { readAiImage(aiImageFile.files && aiImageFile.files[0]); });
    aiImageRemove.addEventListener("click", function () { clearAiImage(); updateAiStatus(); });
    aiCard.addEventListener("paste", function (event) {
      if (aiRequestPending || !isSystemAdminSession()) return;
      try {
        var selected = window.DcatsConciergeImages.pastedFile(event);
        if (selected) readAiImage(selected);
      } catch (error) { aiStatusState = "aiImageInvalid"; updateAiStatus(); }
    });
    aiStatus = createElement("p", "dcats-concierge-ai-status");
    aiStatus.id = "dcats-concierge-ai-status";
    aiStatus.setAttribute("role", "status");
    aiStatus.setAttribute("aria-live", "polite");
    aiAnswer = createElement("p", "dcats-concierge-ai-answer");
    aiAnswer.hidden = true;
    aiAnswer.setAttribute("tabindex", "-1");
    businessStatus = createElement("section", "dcats-concierge-ai-business");
    businessStatus.hidden = true;
    businessStatus.setAttribute("role", "status");
    businessStatus.setAttribute("aria-live", "polite");
    businessStatus.appendChild(createCopyElement("h3", "", "businessTitle"));
    businessStatusBody = createElement("p", "dcats-concierge-ai-answer");
    businessStatus.appendChild(businessStatusBody);
    aiAnsweredQuestion = createElement("details", "dcats-concierge-ai-answered-question");
    aiAnsweredQuestion.hidden = true;
    aiAnsweredQuestion.appendChild(createCopyElement("summary", "", "answeredQuestion"));
    aiAnsweredQuestionText = createElement("p");
    aiAnsweredQuestion.appendChild(aiAnsweredQuestionText);
    aiGuide = createElement("p", "dcats-concierge-ai-guide");
    aiGuide.hidden = true;
    aiScreenButton = createElement("button", "dcats-concierge-ai-button dcats-concierge-ai-screen-button");
    aiScreenButton.type = "button";
    aiScreenButton.hidden = true;
    aiScreenButton.addEventListener("click", runScreenEntry);
    aiOrderAction = createElement("div", "dcats-concierge-ai-order-action");
    aiOrderAction.hidden = true;
    aiOrderNote = createCopyElement("p", "dcats-concierge-ai-guide", "aiTestOrderNote");
    aiOrderButton = createCopyElement("button", "dcats-concierge-ai-button", "aiTestOrderOpen");
    aiOrderButton.type = "button";
    aiOrderButton.addEventListener("click", runTestOrderEntry);
    aiOrderAction.appendChild(aiOrderNote);
    aiOrderAction.appendChild(aiOrderButton);
    aiUsage = createElement("div", "dcats-concierge-ai-usage");
    aiUsage.hidden = true;
    var aiFeedback = createElement("div", "dcats-concierge-ai-feedback");
    aiFeedback.appendChild(aiAnsweredQuestion);
    aiFeedback.appendChild(aiStatus);
    aiFeedback.appendChild(aiAnswer);
    aiFeedback.appendChild(businessStatus);
    aiFeedback.appendChild(aiGuide);
    aiFeedback.appendChild(aiScreenButton);
    aiFeedback.appendChild(aiOrderAction);
    aiFeedback.appendChild(aiUsage);
    var aiConversationActions = createElement("div", "dcats-concierge-ai-conversation-actions");
    aiConversationActions.appendChild(aiFollowupButton);
    aiConversationActions.appendChild(aiNewQuestionButton);
    aiFeedback.appendChild(aiConversationActions);
    aiCard.appendChild(aiTitle);
    aiCard.appendChild(aiHelp);
    aiCard.appendChild(createCopyElement("p", "dcats-concierge-ai-conversation-hint", "aiConversationHint"));
    aiCard.appendChild(aiHistory);
    aiCard.appendChild(aiQuestionLabel);
    aiCard.appendChild(aiQuestionInput);
    aiCard.appendChild(aiCharCounter);
    aiCard.appendChild(aiImageLabel);
    aiCard.appendChild(aiImageFile);
    aiCard.appendChild(aiImageHint);
    aiCard.appendChild(aiImagePreview);
    aiCard.appendChild(aiImageRemove);
    aiCard.appendChild(aiAskButton);
    aiCard.appendChild(aiFeedback);
    aiCard.appendChild(aiPrivacy);

    bridgeCard = createElement("section", "dcats-concierge-bridge-card");
    bridgeCard.setAttribute("aria-labelledby", "dcats-concierge-bridge-title");
    var bridgeTitle = createCopyElement("h3", "dcats-concierge-bridge-title", "bridgeLegend");
    bridgeTitle.id = "dcats-concierge-bridge-title";
    bridgeButton = createCopyElement("button", "dcats-concierge-bridge-button", "bridgeCheck");
    bridgeButton.type = "button";
    bridgeButton.setAttribute("aria-describedby", "dcats-concierge-bridge-help dcats-concierge-bridge-cost dcats-concierge-bridge-status");
    var bridgeHelp = createCopyElement("p", "dcats-concierge-bridge-help", "bridgeHelp");
    bridgeHelp.id = "dcats-concierge-bridge-help";
    var bridgeInboxHelp = createCopyElement("p", "dcats-concierge-bridge-inbox-help", "bridgeInboxHelp");
    bridgeInboxHelp.id = "dcats-concierge-bridge-inbox-help";
    var bridgeActions = createElement("div", "dcats-concierge-bridge-actions");
    var bridgeSalesAction = createElement("div", "dcats-concierge-bridge-action");
    var bridgeSalesLabel = createCopyElement("label", "dcats-concierge-bridge-label", "bridgeSalesFile");
    bridgeSalesLabel.setAttribute("for", "dcats-concierge-bridge-sales-file");
    bridgeSalesFileInput = createElement("input", "dcats-concierge-bridge-input");
    bridgeSalesFileInput.id = "dcats-concierge-bridge-sales-file";
    bridgeSalesFileInput.type = "text";
    bridgeSalesFileInput.value = "sales.csv";
    bridgeSalesFileInput.setAttribute("autocomplete", "off");
    bridgeSalesFileInput.setAttribute("spellcheck", "false");
    bridgeSalesButton = createCopyElement("button", "dcats-concierge-bridge-button is-secondary", "bridgePrepareSales");
    bridgeSalesButton.type = "button";
    bridgeTestSalesButton = createCopyElement("button", "dcats-concierge-bridge-button is-secondary", "bridgeStageTestSales");
    bridgeTestSalesButton.type = "button";
    bridgeSalesAction.appendChild(bridgeSalesLabel);
    bridgeSalesAction.appendChild(bridgeSalesFileInput);
    bridgeSalesAction.appendChild(bridgeSalesButton);
    bridgeSalesAction.appendChild(bridgeTestSalesButton);
    var bridgeCustomerAction = createElement("div", "dcats-concierge-bridge-action");
    var bridgeCustomerLabel = createCopyElement("label", "dcats-concierge-bridge-label", "bridgeCustomerFile");
    bridgeCustomerLabel.setAttribute("for", "dcats-concierge-bridge-customer-file");
    bridgeCustomerFileInput = createElement("input", "dcats-concierge-bridge-input");
    bridgeCustomerFileInput.id = "dcats-concierge-bridge-customer-file";
    bridgeCustomerFileInput.type = "text";
    bridgeCustomerFileInput.value = "customers.csv";
    bridgeCustomerFileInput.setAttribute("autocomplete", "off");
    bridgeCustomerFileInput.setAttribute("spellcheck", "false");
    bridgeCustomerButton = createCopyElement("button", "dcats-concierge-bridge-button is-secondary", "bridgePrepareCustomer");
    bridgeCustomerButton.type = "button";
    bridgeCustomerAction.appendChild(bridgeCustomerLabel);
    bridgeCustomerAction.appendChild(bridgeCustomerFileInput);
    bridgeCustomerAction.appendChild(bridgeCustomerButton);
    bridgeActions.appendChild(bridgeSalesAction);
    bridgeActions.appendChild(bridgeCustomerAction);
    var bridgeDesktopHelp = createCopyElement("p", "dcats-concierge-bridge-help", "bridgeDesktopHelp");
    bridgeDesktopHelp.id = "dcats-concierge-bridge-desktop-help";
    var bridgeDesktopActions = createElement("div", "dcats-concierge-bridge-actions");
    bridgeFolderButton = createCopyElement("button", "dcats-concierge-bridge-button is-secondary", "bridgeOpenTestFolder");
    bridgeFolderButton.type = "button";
    bridgeFolderButton.setAttribute("aria-describedby", "dcats-concierge-bridge-desktop-help dcats-concierge-bridge-cost dcats-concierge-bridge-status");
    bridgeLaunchButton = createCopyElement("button", "dcats-concierge-bridge-button is-secondary", "bridgeLaunchHanbaioh");
    bridgeLaunchButton.type = "button";
    bridgeLaunchButton.setAttribute("aria-describedby", "dcats-concierge-bridge-desktop-help dcats-concierge-bridge-cost dcats-concierge-bridge-status");
    bridgeDesktopActions.appendChild(bridgeFolderButton);
    bridgeDesktopActions.appendChild(bridgeLaunchButton);
    var bridgeCost = createCopyElement("p", "dcats-concierge-bridge-cost", "bridgeCost");
    bridgeCost.id = "dcats-concierge-bridge-cost";
    bridgeStatus = createElement("p", "dcats-concierge-bridge-status");
    bridgeStatus.id = "dcats-concierge-bridge-status";
    bridgeStatus.setAttribute("role", "status");
    bridgeStatus.setAttribute("aria-live", "polite");
    var enrollmentCard = createElement("section", "dcats-concierge-enrollment");
    var enrollmentTitle = createCopyElement("h4", "dcats-concierge-bridge-title", "enrollLegend");
    var enrollmentHelp = createCopyElement("p", "dcats-concierge-bridge-help", "enrollHelp");
    var enrollmentLabel = createCopyElement("label", "dcats-concierge-bridge-label", "enrollFile");
    enrollmentLabel.setAttribute("for", "dcats-concierge-enrollment-file");
    enrollFileInput = createElement("input", "dcats-concierge-bridge-input");
    enrollFileInput.id = "dcats-concierge-enrollment-file";
    enrollFileInput.type = "file";
    enrollFileInput.accept = ".json,application/json";
    enrollButton = createCopyElement("button", "dcats-concierge-bridge-button is-secondary", "enrollSubmit");
    enrollButton.type = "button";
    enrollStatus = createElement("p", "dcats-concierge-bridge-status");
    enrollStatus.id = "dcats-concierge-enrollment-status";
    enrollStatus.setAttribute("role", "status");
    enrollStatus.setAttribute("aria-live", "polite");
    enrollButton.setAttribute("aria-describedby", "dcats-concierge-enrollment-status");
    enrollmentCard.appendChild(enrollmentTitle);
    enrollmentCard.appendChild(enrollmentHelp);
    enrollmentCard.appendChild(enrollmentLabel);
    enrollmentCard.appendChild(enrollFileInput);
    enrollmentCard.appendChild(enrollButton);
    enrollmentCard.appendChild(enrollStatus);
    var reviewCard = createElement("section", "dcats-concierge-review");
    var reviewTitle = createCopyElement("h4", "dcats-concierge-bridge-title", "reviewLegend");
    var reviewHelp = createCopyElement("p", "dcats-concierge-bridge-help", "reviewHelp");
    var reviewConfirmLabel = createElement("label", "dcats-concierge-review-confirm");
    reviewConfirmInput = createElement("input");
    reviewConfirmInput.type = "checkbox";
    reviewConfirmInput.id = "dcats-concierge-review-confirm";
    reviewConfirmLabel.appendChild(reviewConfirmInput);
    reviewConfirmLabel.appendChild(createCopyElement("span", "", "reviewConfirm"));
    reviewButton = createCopyElement("button", "dcats-concierge-bridge-button is-secondary", "reviewSubmit");
    reviewButton.type = "button";
    reviewStatus = createElement("p", "dcats-concierge-bridge-status");
    reviewStatus.id = "dcats-concierge-review-status";
    reviewStatus.setAttribute("role", "status");
    reviewStatus.setAttribute("aria-live", "polite");
    reviewButton.setAttribute("aria-describedby", "dcats-concierge-review-status");
    reviewCard.appendChild(reviewTitle);
    reviewCard.appendChild(reviewHelp);
    reviewCard.appendChild(reviewConfirmLabel);
    reviewCard.appendChild(reviewButton);
    reviewCard.appendChild(reviewStatus);
    var backupCard = createElement("section", "dcats-concierge-backup-enrollment");
    backupCard.appendChild(createCopyElement("h4", "dcats-concierge-bridge-title", "backupLegend"));
    backupCard.appendChild(createCopyElement("p", "dcats-concierge-bridge-help", "backupHelp"));
    backupIssueButton = createCopyElement("button", "dcats-concierge-bridge-button is-secondary", "backupIssue");
    backupIssueButton.type = "button";
    var backupTicketLabel = createCopyElement("label", "dcats-concierge-bridge-label", "backupTicket");
    backupTicketLabel.htmlFor = "dcats-concierge-backup-ticket";
    backupTicketInput = createElement("textarea", "dcats-concierge-bridge-input");
    backupTicketInput.id = "dcats-concierge-backup-ticket";
    backupTicketInput.readOnly = true;
    backupTicketInput.rows = 3;
    backupTicketInput.autocomplete = "off";
    backupTicketInput.spellcheck = false;
    backupCopyButton = createCopyElement("button", "dcats-concierge-bridge-button is-secondary", "backupCopy");
    backupCopyButton.type = "button";
    backupStatus = createElement("p", "dcats-concierge-bridge-status");
    backupStatus.id = "dcats-concierge-backup-status";
    backupStatus.setAttribute("role", "status");
    backupStatus.setAttribute("aria-live", "polite");
    backupIssueButton.setAttribute("aria-describedby", backupStatus.id);
    backupCard.appendChild(backupIssueButton);
    backupCard.appendChild(backupTicketLabel);
    backupCard.appendChild(backupTicketInput);
    backupCard.appendChild(backupCopyButton);
    backupCard.appendChild(backupStatus);
    bridgeCard.appendChild(bridgeTitle);
    bridgeCard.appendChild(bridgeButton);
    bridgeCard.appendChild(bridgeHelp);
    bridgeCard.appendChild(bridgeInboxHelp);
    bridgeCard.appendChild(bridgeActions);
    bridgeCard.appendChild(bridgeDesktopHelp);
    bridgeCard.appendChild(bridgeDesktopActions);
    bridgeCard.appendChild(bridgeCost);
    bridgeCard.appendChild(bridgeStatus);
    bridgeCard.appendChild(enrollmentCard);
    bridgeCard.appendChild(reviewCard);
    bridgeCard.appendChild(backupCard);
    var loginCard = createElement("section", "dcats-concierge-login-pilot");
    loginCard.appendChild(createCopyElement("h4", "dcats-concierge-bridge-title", "loginLegend"));
    loginCard.appendChild(createCopyElement("p", "dcats-concierge-bridge-help", "loginHelp"));
    loginButton = createCopyElement("button", "dcats-concierge-bridge-button is-secondary", "loginSubmit");
    loginButton.type = "button";
    loginButton.id = "dcats-concierge-login-submit";
    loginStatus = createElement("p", "dcats-concierge-bridge-status");
    loginStatus.id = "dcats-concierge-login-status";
    loginStatus.setAttribute("role", "status");
    loginStatus.setAttribute("aria-live", "polite");
    loginButton.setAttribute("aria-describedby", loginStatus.id);
    loginButton.addEventListener("click", runPilotLogin);
    loginCard.appendChild(loginButton);
    loginCard.appendChild(loginStatus);
    bridgeCard.appendChild(loginCard);
    var salesCard = createElement("section", "dcats-concierge-login-pilot");
    salesCard.appendChild(createCopyElement("h4", "dcats-concierge-bridge-title", "salesLegend"));
    salesCard.appendChild(createCopyElement("p", "dcats-concierge-bridge-help", "salesHelp"));
    var salesLabel = createCopyElement("label", "dcats-concierge-bridge-label", "salesFile");
    salesLabel.htmlFor = "dcats-concierge-test-sales-file";
    salesFileInput = createElement("input", "dcats-concierge-bridge-input");
    salesFileInput.id = salesLabel.htmlFor;
    salesFileInput.type = "text";
    salesFileInput.maxLength = 100;
    salesFileInput.autocomplete = "off";
    salesFileInput.addEventListener("input", updatePilotTestSale);
    salesButton = createCopyElement("button", "dcats-concierge-bridge-button", "salesSubmit");
    salesButton.type = "button";
    salesButton.id = "dcats-concierge-test-sales-submit";
    salesButton.addEventListener("click", runPilotTestSale);
    salesStatus = createElement("p", "dcats-concierge-bridge-status");
    salesStatus.id = "dcats-concierge-test-sales-status";
    salesStatus.setAttribute("role", "status");
    salesStatus.setAttribute("aria-live", "polite");
    salesButton.setAttribute("aria-describedby", salesStatus.id);
    salesCard.appendChild(salesLabel); salesCard.appendChild(salesFileInput);
    salesCard.appendChild(salesButton); salesCard.appendChild(salesStatus);
    bridgeCard.appendChild(salesCard);
    var companyCard = createElement("section", "dcats-concierge-company");
    companyCard.appendChild(createCopyElement("h4", "dcats-concierge-bridge-title", "companyLegend"));
    companyCard.appendChild(createCopyElement("p", "dcats-concierge-bridge-help", "companyTarget"));
    companyCard.appendChild(createCopyElement("p", "dcats-concierge-bridge-help", "companyAccountHelp"));
    var registrationButton = createCopyElement("button", "dcats-concierge-bridge-button is-secondary", "companyRegistrationGuide");
    registrationButton.type = "button"; registrationButton.id = "dcats-concierge-company-registration";
    var registrationGuide = createElement("div", "dcats-concierge-bridge-action");
    registrationGuide.id = "dcats-concierge-company-registration-guide"; registrationGuide.hidden = true;
    registrationButton.setAttribute("aria-controls", registrationGuide.id); registrationButton.setAttribute("aria-expanded", "false");
    registrationGuide.appendChild(createCopyElement("p", "dcats-concierge-bridge-help", "companyRegistrationStep1"));
    ["companyRegistrationStep2", "companyRegistrationStep3", "companyRegistrationSafety"].forEach(function (key) {
      registrationGuide.appendChild(createCopyElement("p", "dcats-concierge-bridge-help", key));
    });
    registrationButton.addEventListener("click", function () {
      registrationGuide.hidden = !registrationGuide.hidden;
      registrationButton.setAttribute("aria-expanded", String(!registrationGuide.hidden));
    });
    companyCard.appendChild(registrationButton); companyCard.appendChild(registrationGuide);
    companyLoginButton = createCopyElement("button", "dcats-concierge-bridge-button is-secondary", "companyLogin");
    companyLoginButton.type = "button"; companyLoginButton.id = "dcats-concierge-company-login";
    companyCard.appendChild(companyLoginButton);
    companyCard.appendChild(createCopyElement("p", "dcats-concierge-bridge-help", "companyCsvHelp"));
    ["products", "customers", "sales"].forEach(function (category) {
      var row = createElement("section", "dcats-concierge-bridge-action");
      row.appendChild(createCopyElement("h4", "dcats-concierge-bridge-title", "company" + category));
      var input = createElement("input", "dcats-concierge-bridge-input");
      input.type = "file"; input.accept = ".csv,text/csv"; input.id = "dcats-company-" + category + "-file";
      var label = createCopyElement("label", "dcats-concierge-bridge-label", "companyCsvFile");
      label.setAttribute("for", input.id); row.appendChild(label); row.appendChild(input);
      var prepare = createCopyElement("button", "dcats-concierge-bridge-button is-secondary", "companyPrepare");
      prepare.type = "button"; prepare.id = "dcats-company-" + category + "-prepare";
      var exportButton = createCopyElement("button", "dcats-concierge-bridge-button is-secondary", "companyExportPending");
      exportButton.type = "button"; exportButton.disabled = true;
      row.appendChild(prepare); row.appendChild(exportButton);
      companyRows.push({ category: category, input: input, button: prepare });
      input.addEventListener("change", updateCompanyStatus);
      prepare.addEventListener("click", function () { runCompanyOperation(category, input.files && input.files[0]); });
      companyCard.appendChild(row);
    });
    companyStatus = createElement("p", "dcats-concierge-bridge-status");
    companyStatus.id = "dcats-concierge-company-status";
    companyStatus.setAttribute("role", "status"); companyStatus.setAttribute("aria-live", "polite");
    companyLoginButton.setAttribute("aria-describedby", companyStatus.id);
    companyLoginButton.addEventListener("click", function () { runCompanyOperation("account"); });
    companyCard.appendChild(companyStatus); bridgeCard.appendChild(companyCard);

    panelBody.appendChild(characterField);
    panelBody.appendChild(modeField);
    panelBody.appendChild(floatingCard);
    conciergeHelp = createCopyElement("p", "dcats-concierge-help", "help");
    panelBody.appendChild(conciergeHelp);
    panel.appendChild(panelHead);
    panel.appendChild(panelBody);

    root.appendChild(mover);
    root.appendChild(launcher);
    root.appendChild(panel);
    questionTail = createElement("div", "dcats-concierge-question-tail");
    questionTail.setAttribute("aria-hidden", "true");
    questionTail.hidden = true;
    root.appendChild(questionTail);
    document.body.appendChild(root);

    hitTarget.addEventListener("click", function () {
      if (Date.now() < suppressHitTargetClickUntil) return;
      showBubble(copy(STATE_MESSAGE_KEYS.greeting), 2400);
      playExternalState("greeting", 1200);
      openPanel("question");
    });
    hitTarget.addEventListener("pointerdown", onDragPointerDown);
    hitTarget.addEventListener("lostpointercapture", onDragPointerEnd);
    bindDragSurface(document);
    launcher.addEventListener("click", function () {
      if (panelOpen && panelView === "settings") closePanel();
      else openPanel("settings");
    });
    panelClose.addEventListener("click", closePanel);
    characterButtons.forEach(function (button) {
      button.addEventListener("click", function () { selectCharacter(button.dataset.value); });
    });
    modeButtons.forEach(function (button) {
      button.addEventListener("click", function () { selectMode(button.dataset.value); });
    });
    floatingButton.addEventListener("click", toggleFloatingWindow);
    aiAskButton.addEventListener("click", runAiRequest);
    aiQuestionInput.addEventListener("keydown", function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        runAiRequest();
      }
    });
    bridgeButton.addEventListener("click", checkWindowsBridge);
    bridgeSalesButton.addEventListener("click", function () {
      prepareWindowsBridgeCsv("prepare_sales_import", bridgeSalesFileInput && bridgeSalesFileInput.value);
    });
    bridgeTestSalesButton.addEventListener("click", function () {
      prepareWindowsBridgeCsv("stage_test_company_sales_import", bridgeSalesFileInput && bridgeSalesFileInput.value);
    });
    bridgeCustomerButton.addEventListener("click", function () {
      prepareWindowsBridgeCsv("prepare_customer_import", bridgeCustomerFileInput && bridgeCustomerFileInput.value);
    });
    bridgeFolderButton.addEventListener("click", function () {
      runWindowsBridgeRequest("open_test_company_import_folder", null, "bridgeFolderWorking");
    });
    bridgeLaunchButton.addEventListener("click", function () {
      runWindowsBridgeRequest("launch_hanbaioh25", null, "bridgeLaunchWorking");
    });
    enrollButton.addEventListener("click", submitPendingDeviceEnrollment);
    enrollFileInput.addEventListener("change", previewPendingDeviceReview);
    reviewConfirmInput.addEventListener("change", updateReviewStatus);
    reviewButton.addEventListener("click", submitDeviceApproval);
    backupIssueButton.addEventListener("click", issueBackupEnrollment);
    backupCopyButton.addEventListener("click", copyBackupEnrollment);
    document.addEventListener("keydown", onPresentationKeyDown);
    document.addEventListener("pointerdown", onPresentationPointerDown, { passive: true });
    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("click", onAppInteraction, true);
    window.addEventListener("dcats:concierge-state", onConciergeState);
    document.addEventListener("visibilitychange", syncRunningState);
    window.addEventListener("resize", scheduleViewportSync, { passive: true });
    bindQuestionViewport(window, true);
    if (typeof ResizeObserver === "function") {
      var questionSizeObserver = new ResizeObserver(syncQuestionPlacement);
      questionSizeObserver.observe(panel);
    }
    if (reduceMotionQuery) {
      if (reduceMotionQuery.addEventListener) reduceMotionQuery.addEventListener("change", syncRunningState);
      else if (reduceMotionQuery.addListener) reduceMotionQuery.addListener(syncRunningState);
    }
    if (typeof MutationObserver === "function") {
      languageObserver = new MutationObserver(refreshCopy);
      languageObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    }

    syncSettingsOwner();
    applySettings();
    updateFloatingControls();
    updateBridgeStatus();
    observeScreens();
    syncVisibility();
  }

  function onPresentationKeyDown(event) {
    if (event.key === "Escape" && panelOpen) closePanel();
  }

  function onPresentationPointerDown(event) {
    if (!panelOpen || panel.contains(event.target) || launcher.contains(event.target) || hitTarget.contains(event.target)) return;
    closePanel();
  }

  function supportsFloatingWindow() {
    return !!(window.documentPictureInPicture && typeof window.documentPictureInPicture.requestWindow === "function");
  }

  function isFloatingWindowOpen() {
    return !!(floatingWindow && !floatingWindow.closed);
  }

  function viewportWindow() {
    return isFloatingWindowOpen() ? floatingWindow : window;
  }

  function presentationDocument() {
    return isFloatingWindowOpen() ? floatingWindow.document : document;
  }

  function isPresentationHidden() {
    var activeDocument = presentationDocument();
    return !!(activeDocument && activeDocument.hidden);
  }

  function updateFloatingControls(statusKey) {
    if (!floatingButton || !floatingStatus) return;
    var supported = supportsFloatingWindow();
    var floating = isFloatingWindowOpen();
    floatingButton.disabled = floatingRequestPending || !supported;
    floatingButton.textContent = copy(floating ? "floatingReturn" : "floatingOpen");
    floatingButton.setAttribute("aria-pressed", String(floating));
    var resolvedStatusKey = statusKey || (floating ? "floatingActive" : (!supported ? "floatingUnsupported" : ""));
    floatingStatus.textContent = resolvedStatusKey ? copy(resolvedStatusKey) : "";
    floatingStatus.hidden = !resolvedStatusKey;
  }

  function clearAiImage() {
    aiImageToken += 1;
    aiImagePending = false;
    aiImageData = "";
    if (aiImageFile) aiImageFile.value = "";
    if (aiImagePreview) { aiImagePreview.removeAttribute("src"); aiImagePreview.hidden = true; }
    if (aiImageRemove) aiImageRemove.hidden = true;
    if (aiStatusState === "aiImageReading") aiStatusState = "aiIdle";
  }

  async function readAiImage(selected) {
    if (aiRequestPending || !isSystemAdminSession()) return;
    clearAiImage();
    if (!selected) { updateAiStatus(); return; }
    var token = ++aiImageToken, owner = currentSettingsOwner();
    aiImagePending = true;
    aiStatusState = "aiImageReading";
    updateAiStatus();
    try {
      var data = await window.DcatsConciergeImages.prepare(selected, aiCard.ownerDocument);
      if (token !== aiImageToken || owner !== currentSettingsOwner() || !isSystemAdminSession()) return;
      aiImageData = data;
      aiImagePreview.src = "data:image/png;base64," + data;
      aiImagePreview.alt = copy("aiImage");
      aiImagePreview.hidden = false;
      aiImageRemove.hidden = false;
      aiStatusState = "aiIdle";
    } catch (error) {
      if (token !== aiImageToken || owner !== currentSettingsOwner() || !isSystemAdminSession()) return;
      aiStatusState = error && error.message === "image_large" ? "aiImageLarge" : "aiImageInvalid";
    } finally {
      if (token === aiImageToken) { aiImagePending = false; updateAiStatus(); }
    }
  }

  function renderAiUsage(usage) {
    if (!aiUsage) return;
    while (aiUsage.children.length) aiUsage.removeChild(aiUsage.children[0]);
    aiUsage.textContent = "";
    aiUsage.setAttribute("role", "group");
    aiUsage.setAttribute("aria-label", copy("aiTokenTitle"));
    aiUsage.title = copy("aiTokenHint");
    if (!usage || !Number.isFinite(usage.input_tokens) || !Number.isFinite(usage.output_tokens) || usage.input_tokens < 0 || usage.output_tokens < 0) {
      aiUsage.appendChild(createElement("span", "", copy("aiTokenUnknown")));
    } else {
      var input = Math.floor(usage.input_tokens), output = Math.floor(usage.output_tokens), total = input + output;
      aiUsage.title = copy("aiTokenParts", { input: input, output: output }) + "\n" + copy("aiTokenHint");
      aiUsage.appendChild(createElement("span", "dcats-token-total", copy("aiTokenTotal", { total: total })));
      var bar = createElement("meter", "dcats-token-bar");
      bar.setAttribute("aria-label", copy("aiTokenParts", { input: input, output: output }));
      bar.setAttribute("aria-valuetext", copy("aiTokenParts", { input: input, output: output }));
      bar.min = 0;
      bar.max = Math.max(1, total);
      bar.value = input;
      bar.classList.toggle("is-empty", total === 0);
      aiUsage.appendChild(bar);
    }
    aiUsage.hidden = false;
  }

  function clearAiConversation() {
    aiConversation = [];
    aiLastQuestion = aiLastImage = "";
    aiHistoryKey = "";
    if (aiHistory) { aiHistory.open = false; aiHistory.hidden = true; }
    if (aiHistoryBody) while (aiHistoryBody.children.length) aiHistoryBody.removeChild(aiHistoryBody.children[0]);
  }

  function renderAiConversation() {
    if (!aiHistoryBody) return;
    var earlier = aiAnswer.hidden ? aiConversation : aiConversation.slice(0, -1);
    aiHistory.hidden = !earlier.length;
    var key = JSON.stringify([activeLanguage(), earlier]);
    if (key === aiHistoryKey) return;
    aiHistoryKey = key;
    while (aiHistoryBody.children.length) aiHistoryBody.removeChild(aiHistoryBody.children[0]);
    earlier.forEach(function (turn) {
      var item = createElement("section", "dcats-concierge-ai-history-turn");
      item.appendChild(createElement("strong", "", copy("aiHistoryQuestion")));
      item.appendChild(createElement("p", "", turn.question));
      item.appendChild(createElement("strong", "", copy("aiHistoryAnswer")));
      item.appendChild(createElement("p", "", turn.answer));
      aiHistoryBody.appendChild(item);
    });
  }

  function clearAiResult() {
    if (businessStatus) { businessStatus.hidden = true; businessStatusBody.textContent = ""; }
    if (questionAnswerOnly) setQuestionAnswerOnly(false);
    aiScreenProposal = null;
    aiScreenPending = false;
    if (aiScreenButton) aiScreenButton.hidden = true;
    aiOrderProposal = null;
    aiOrderPending = false;
    if (aiOrderAction) aiOrderAction.hidden = true;
    aiLastUsage = null;
    if (aiAnswer) {
      aiAnswer.textContent = "";
      aiAnswer.hidden = true;
    }
    if (aiAnsweredQuestion) {
      aiAnsweredQuestion.open = false;
      aiAnsweredQuestion.hidden = true;
      aiAnsweredQuestionText.textContent = "";
    }
    if (aiGuide) {
      aiGuide.textContent = "";
      aiGuide.hidden = true;
    }
    if (aiUsage) {
      aiUsage.textContent = "";
      aiUsage.hidden = true;
    }
  }

  function resetAiQuestion() {
    cancelBusinessFlow();
    // Invalidate local completions; an already submitted provider request is not cancelled.
    aiRequestToken += 1;
    aiRequestPending = false;
    aiStatusState = "aiIdle";
    clearAiConversation();
    if (requestUi) requestUi.resetDraft();
    if (aiQuestionInput) aiQuestionInput.value = "";
    clearAiImage();
    clearAiResult();
    updateAiStatus();
  }

  function updateAiStatus() {
    if (!aiAskButton || !aiQuestionInput || !aiStatus) return;
    var reviewing = !!(requestUi && requestUi.pending());
    var conversationBusy = businessPending || aiRequestPending || aiImagePending || reviewing || aiOrderPending || aiScreenPending;
    aiFollowupButton.disabled = aiNewQuestionButton.disabled = conversationBusy;
    aiFollowupButton.hidden = !aiConversation.length || aiAnswer.hidden;
    aiNewQuestionButton.hidden = !aiConversation.length;
    renderAiConversation();
    syncQuestionAnswerMode();
    aiAskButton.disabled = aiRequestPending || aiImagePending || reviewing || aiOrderPending || aiScreenPending;
    aiAskButton.textContent = copy(aiRequestPending ? "aiWorking" : "aiAsk");
    aiAskButton.setAttribute("aria-busy", String(aiRequestPending));
    aiQuestionInput.disabled = aiRequestPending || reviewing || aiOrderPending || aiScreenPending;
    if (aiImageFile) aiImageFile.disabled = aiRequestPending || reviewing || aiOrderPending || aiScreenPending;
    if (aiImageRemove) aiImageRemove.disabled = aiRequestPending || reviewing || aiOrderPending || aiScreenPending;
    aiQuestionInput.placeholder = copy("aiPlaceholder");
    if (aiCharCounter) aiCharCounter.textContent = aiQuestionInput.value.length + " / 800";
    aiStatus.textContent = copy(aiStatusState);
    aiStatus.classList.toggle("is-success", aiStatusState === "aiDone" || aiStatusState === "aiScreenOpened");
    aiStatus.classList.toggle("is-error", ["aiImageInvalid", "aiImageLarge", "aiInvalidQuestion", "aiNotConfigured", "aiConfigurationInvalid", "aiForbidden", "aiRateLimited", "aiProviderFailed", "aiFailed", "aiTestOrderCartBusy", "aiTestOrderFailed", "aiScreenDraft", "aiScreenUnavailable", "aiScreenStale"].indexOf(aiStatusState) >= 0);
    if (aiLastUsage) renderAiUsage(aiLastUsage);
    if (aiScreenButton) {
      if (aiScreenProposal && !aiScreenPending && window.DcatsConciergeAiApi && typeof window.DcatsConciergeAiApi.describeScreen === "function") {
        var currentDestination = window.DcatsConciergeAiApi.describeScreen(aiScreenProposal.screenId);
        if (currentDestination && currentDestination.screenId === aiScreenProposal.screenId) aiScreenProposal.label = currentDestination.label;
        else aiScreenButton.hidden = true;
      }
      aiScreenButton.disabled = aiScreenPending;
      aiScreenButton.setAttribute("aria-busy", String(aiScreenPending));
      aiScreenButton.textContent = copy(aiScreenPending ? "aiScreenOpening" : "aiScreenOpen", { screen: aiScreenProposal ? aiScreenProposal.label : "" });
    }
    if (aiOrderButton) {
      aiOrderButton.disabled = aiOrderPending;
      aiOrderButton.textContent = copy(aiOrderPending ? "aiTestOrderOpening" : "aiTestOrderOpen");
      aiOrderButton.setAttribute("aria-busy", String(aiOrderPending));
      aiOrderNote.textContent = copy("aiTestOrderNote");
    }
  }

  function revealAiFeedback() {
    if (!panelOpen || !panelBody || !aiStatus) return;
    if (questionAnswerOnly) { panelBody.scrollTop = 0; return; }
    var focused = presentationDocument().activeElement;
    if (focused && panel.contains(focused) && !aiCard.contains(focused)) return;
    var bounds = panelBody.getBoundingClientRect();
    var feedbackNode = requestUi && requestUi.previewElement() || aiStatus;
    var feedback = feedbackNode.getBoundingClientRect();
    // Scroll only this panel, never its host page or the user's other window.
    if (bounds.height > 0) {
      panelBody.scrollTop = Math.max(0, (Number(panelBody.scrollTop) || 0) + feedback.top - bounds.top - 8);
    }
  }

  function syncAiControls(systemAdmin) {
    if (!aiCard || !panelBody || !conciergeHelp) return;
    if (systemAdmin) {
      if (!aiCard.parentElement) panelBody.insertBefore(aiCard, bridgeCard && bridgeCard.parentElement ? bridgeCard : conciergeHelp);
      if (!requestUi && window.DcatsConciergeRequestsUi) {
        requestUi = window.DcatsConciergeRequestsUi.mount(panelBody, {
          before: aiCard.nextSibling,
          context: function () { return { owner: currentSettingsOwner(), admin: isSystemAdminSession(), language: activeLanguage(), screenId: currentAiScreenId(window.DcatsConciergeAiApi) }; },
          api: function () { return window.DcatsConciergeRequestApi; },
          changed: updateAiStatus,
          accepted: function () {
            aiQuestionInput.value = "";
            clearAiImage();
            updateAiStatus();
          },
          edit: function (draft) {
            aiQuestionInput.value = draft.question;
            clearAiImage();
            aiImageData = draft.image;
            if (draft.image) {
              aiImagePreview.src = "data:image/png;base64," + draft.image;
              aiImagePreview.hidden = false;
              aiImageRemove.hidden = false;
            }
            clearAiResult();
            aiStatusState = "aiIdle";
            updateAiStatus();
            aiQuestionInput.focus();
          }
        });
      }
      if (requestUi) requestUi.sync();
      updateAiStatus();
      return;
    }
    cancelBusinessFlow();
    aiRequestToken += 1;
    clearAiConversation();
    aiRequestPending = false;
    aiStatusState = "aiIdle";
    if (aiQuestionInput) aiQuestionInput.value = "";
    clearAiImage();
    clearAiResult();
    if (requestUi) { requestUi.destroy(); requestUi = null; }
    if (aiCard.parentElement) aiCard.parentElement.removeChild(aiCard);
  }

  function aiFailureStatus(error) {
    var code = String(error && error.message || "");
    if (Number(error && error.status) === 401 || Number(error && error.status) === 403) return "aiForbidden";
    if (code.indexOf("forbidden") >= 0 || code.indexOf("authorization") >= 0 || code.indexOf("system_admin_required") >= 0) return "aiForbidden";
    if (code.indexOf("invalid_image") >= 0 || code.indexOf("body_too_large") >= 0) return "aiImageInvalid";
    if (code.indexOf("invalid_") >= 0) return "aiInvalidQuestion";
    if (code.indexOf("ai_not_configured") >= 0 || code.indexOf("missing_env") >= 0) return "aiNotConfigured";
    if (code.indexOf("configuration_invalid") >= 0 || code.indexOf("service_not_configured") >= 0) return "aiConfigurationInvalid";
    if (code.indexOf("message_log_unavailable") >= 0) return "aiLogUnavailable";
    if (code.indexOf("message_in_progress") >= 0 || code.indexOf("idempotency_conflict") >= 0) return "aiMessagePending";
    if (code.indexOf("rate_limited") >= 0) return "aiRateLimited";
    if (code.indexOf("provider_failed") >= 0) return "aiProviderFailed";
    return "aiFailed";
  }

  function currentAiScreenId(api) {
    var screen = activeScreenName();
    var allowed = api && api.allowedScreens;
    return allowed && allowed[screen] ? screen : "menu";
  }


  function cancelBusinessFlow() {
    if (businessFlow) businessFlow.cancel();
    businessFlow = null;
  }
  function renderBusinessFlow(value) {
    if (!businessStatusBody || !value) return;
    var labels = { offered: copy("businessOffered"), running: copy("businessRunning"), completed: copy("businessCompleted"),
      outcome_unknown: copy("businessUnknown"), stopped: copy("businessStopped"), cancelled: copy("businessCancelled") };
    var details = [value.companyLabel, value.userLabel, value.targetLabel].filter(Boolean).join(" ／ ");
    var stage = value.state === "running" ? copy(value.stage === "login" ? "businessLogin" : value.stage === "preflight" ? "businessPreflight" : "businessTransfer") : "";
    businessStatusBody.textContent = [labels[value.state] || labels.stopped, details, stage].filter(Boolean).join("\n\n");
    businessStatus.hidden = false;
    if (aiScreenButton) aiScreenButton.hidden = true;
    if (aiOrderAction) aiOrderAction.hidden = true;
    revealAiFeedback();
  }
  async function handleBusinessQuestion(question, offered, token, owner) {
    var runtime = window.DcatsConciergeTestSalesWorkflow, parser = window.DcatsConciergeBusinessFlow;
    var trial = window.DcatsQaSalesTrial;
    if (!runtime || !parser || !isSystemAdminSession() || !trial?.matches(reviewPreviewRecord)) {
      cancelBusinessFlow();
      return;
    }
    if (offered && parser.intent(question) !== "question") {
      businessPending = true; bridgeRequestPending = true; updateAiStatus(); updateBridgeStatus();
      try { var reply = await offered.flow.reply(question, offered.id); if (reply.handled) renderBusinessFlow(reply.result); }
      catch { renderBusinessFlow({ state: "stopped" }); }
      finally { businessPending = false; bridgeRequestPending = false; updateBridgeStatus(); }
      return;
    }
    cancelBusinessFlow();
    var direction = runtime.requestKind(question);
    if (!direction) return;
    var record = reviewPreviewRecord, fileName = trial.fileName;
    if (!record || record.actor_id !== owner || !/^hanbaioh-sales-test-9\d{5}-[a-f0-9]{12}-55\.csv$/.test(fileName)) {
      businessStatusBody.textContent = copy("businessSetup");
      businessStatus.hidden = false; return;
    }
    var flow = runtime.create({ record: record, fileName: fileName,
      current: function () { return { admin: isSystemAdminSession() && trial.matches(record) && panelOpen && businessFlow === flow, owner: currentSettingsOwner(), record: reviewPreviewRecord }; },
      login: async function () { var value = await runPilotLogin(); bridgeRequestPending = businessPending; return value; },
      changed: function (value) { if (panelOpen && businessFlow === flow && owner === currentSettingsOwner() && isSystemAdminSession()) renderBusinessFlow(value); }
    });
    businessFlow = flow;
    try { renderBusinessFlow(await flow.propose(direction)); }
    catch (error) {
      var check = String(error && error.message) === "business_outcome_requires_check";
      renderBusinessFlow({state:check ? "outcome_unknown" : "stopped"});
    }
  }

  async function runAiRequest() {
    if (aiOrderPending || aiScreenPending || businessPending || bridgeRequestPending) return;
    if (aiRequestPending || aiImagePending || (requestUi && requestUi.pending()) || !isSystemAdminSession()) return;
    var question = String(aiQuestionInput && aiQuestionInput.value || "").trim();
    if (!question || question.length > 800) {
      aiStatusState = "aiInvalidQuestion";
      clearAiResult();
      updateAiStatus();
      revealAiFeedback();
      return;
    }
    var api = window.DcatsConciergeAiApi;
    if (!api || typeof api.ask !== "function") {
      aiStatusState = "aiNotConfigured";
      clearAiResult();
      updateAiStatus();
      revealAiFeedback();
      return;
    }
    aiRequestPending = true;
    aiStatusState = "aiWorking";
    if (requestUi) requestUi.beginMessage();
    clearAiResult();
    updateAiStatus();
    revealAiFeedback();
    var offeredBusiness = businessFlow && businessFlow.snapshot().state === "offered" ? { flow: businessFlow, id: businessFlow.snapshot().id } : null;
    var requestToken = ++aiRequestToken, owner = currentSettingsOwner();
    var submitted = { question: question, language: activeLanguage(), screenId: currentAiScreenId(api), image: aiImageData || undefined, classify: true };
    if (aiConversation.length) submitted.history = aiConversation.map(function (turn) { return { question: turn.question, answer: turn.answer }; });
    try {
      var result = await api.ask(submitted);
      if (requestToken !== aiRequestToken || owner !== currentSettingsOwner() || !isSystemAdminSession()) return;
      if (!result || result.error) throw result && result.error || new Error("ai_request_failed");
      var data = result.data;
      if (!data || data.ok !== true || data.performed_action !== false || typeof data.answer !== "string" || !data.answer.trim()) {
        throw new Error("ai_provider_failed");
      }
      var route = data.routing;
      if (!route || ["question", "bug", "suggestion"].indexOf(route.kind) < 0 || typeof route.title !== "string" || route.title.length > 120 || (route.kind !== "question" && !route.title.trim())) throw new Error("ai_provider_failed");
      if (route.kind !== "question" && (!requestUi || !requestUi.prepare({ kind: route.kind, title: route.title, question: submitted.question, image: submitted.image, screenId: submitted.screenId, language: submitted.language, messageId: data.message_id }))) throw new Error("ai_provider_failed");
      aiAnswer.textContent = data.answer.trim();
      aiAnswer.hidden = false;
      if (route.kind === "question" && data.action && data.action.kind === "prepare_test_order" && data.action.requires_confirmation === true && typeof api.prepareTestOrder === "function") {
        aiOrderProposal = { token: requestToken, owner: owner };
        aiOrderAction.hidden = false;
      }
      if (data.guide && typeof data.guide.screen_label === "string" && typeof data.guide.reason === "string") {
        aiGuide.textContent = copy("aiGuide", { screen: data.guide.screen_label, reason: data.guide.reason });
        aiGuide.hidden = false;
        if (route.kind === "question" && !aiOrderProposal && typeof api.describeScreen === "function" && typeof api.openScreen === "function") {
          var destination = api.describeScreen(data.guide.screen_id);
          if (destination && destination.screenId === data.guide.screen_id && typeof destination.label === "string" && destination.label) {
            aiScreenProposal = { screenId: destination.screenId, label: destination.label, contextKey: destination.contextKey, token: requestToken, owner: owner };
            aiScreenButton.hidden = false;
          }
        }
      }
      aiLastUsage = data.usage || {};
      aiLastQuestion = submitted.question;
      aiLastImage = submitted.image || "";
      aiConversation.push({ question: submitted.question, answer: data.answer.trim().slice(0, 3200) });
      while (aiConversation.length > 3 || aiConversation.reduce(function (sum, turn) { return sum + turn.question.length + turn.answer.length; }, 0) > 4000) aiConversation.shift();
      renderAiUsage(aiLastUsage);
      aiStatusState = "aiDone";
      if (route.kind === "question") await handleBusinessQuestion(submitted.question, offeredBusiness, requestToken, owner);
      else cancelBusinessFlow();
    } catch (error) {
      if (requestToken !== aiRequestToken) return;
      aiStatusState = aiFailureStatus(error);
      clearAiResult();
    } finally {
      if (requestToken === aiRequestToken) {
        aiRequestPending = false;
        if (aiStatusState === "aiDone" && panelOpen && panelView === "question" && !(requestUi && requestUi.pending())) {
          var focusAnswer = aiCard.contains(presentationDocument().activeElement);
          aiAnsweredQuestion.open = false;
          setQuestionAnswerOnly(true);
          if (focusAnswer) aiAnswer.focus({ preventScroll: true });
        }
        updateAiStatus();
        revealAiFeedback();
      }
    }
  }

  async function runScreenEntry() {
    if (aiScreenPending || aiOrderPending || aiRequestPending || !aiScreenProposal || !isSystemAdminSession() || (requestUi && requestUi.pending())) return;
    var proposal = aiScreenProposal, api = window.DcatsConciergeAiApi;
    function isCurrent() { return panelOpen && aiScreenProposal === proposal && proposal.token === aiRequestToken && proposal.owner === currentSettingsOwner() && isSystemAdminSession(); }
    if (!isCurrent() || !api || typeof api.openScreen !== "function") return;
    aiScreenPending = true; aiStatusState = "aiScreenOpening"; updateAiStatus();
    try {
      var result = await api.openScreen(proposal.screenId, { isCurrent: isCurrent, contextKey: proposal.contextKey });
      if (!isCurrent()) return;
      if (!result || result.error || !result.data || result.data.ok !== true || result.data.screen_id !== proposal.screenId) throw result && result.error || new Error("screen_open_unavailable");
      aiScreenProposal = null; aiScreenButton.hidden = true; aiStatusState = "aiScreenOpened";
      setQuestionAnswerOnly(true);
    } catch (error) {
      if (!isCurrent()) return;
      var code = String(error && error.message);
      aiStatusState = code === "screen_open_draft" ? "aiScreenDraft" : code === "screen_open_stale" ? "aiScreenStale" : code === "screen_open_forbidden" ? "aiForbidden" : "aiScreenUnavailable";
      if (code !== "screen_open_draft") { aiScreenProposal = null; aiScreenButton.hidden = true; }
    } finally { if (proposal.token === aiRequestToken) { aiScreenPending = false; updateAiStatus(); revealAiFeedback(); } }
  }

  async function runTestOrderEntry() {
    if (aiOrderPending || aiRequestPending || !aiOrderProposal || !isSystemAdminSession()) return;
    var proposal = aiOrderProposal, api = window.DcatsConciergeAiApi;
    function isCurrent() {
      return panelOpen && aiOrderProposal === proposal && proposal.token === aiRequestToken && proposal.owner === currentSettingsOwner() && isSystemAdminSession();
    }
    if (!isCurrent() || !api || typeof api.prepareTestOrder !== "function") return;
    aiOrderPending = true;
    aiStatusState = "aiTestOrderOpening";
    updateAiStatus();
    try {
      // Only this explicit click may request the bounded order-entry handoff.
      var result = await api.prepareTestOrder({ isCurrent: isCurrent });
      if (!isCurrent()) return;
      if (!result || result.error || !result.data || result.data.ok !== true || result.data.order_created !== false) throw result && result.error || new Error("test_order_unavailable");
      aiOrderProposal = null;
      aiOrderAction.hidden = true;
      aiStatusState = "aiTestOrderOpened";
      setQuestionAnswerOnly(true);
    } catch (error) {
      if (!isCurrent()) return;
      aiStatusState = String(error && error.message) === "test_order_cart_busy" ? "aiTestOrderCartBusy" : "aiTestOrderFailed";
    } finally {
      if (proposal.token === aiRequestToken) { aiOrderPending = false; updateAiStatus(); revealAiFeedback(); }
    }
  }

  function updateBridgeStatus() {
    updateCompanyStatus();
    if (!bridgeButton || !bridgeStatus) return;
    bridgeButton.disabled = bridgeRequestPending;
    if (bridgeSalesButton) bridgeSalesButton.disabled = bridgeRequestPending;
    if (bridgeTestSalesButton) bridgeTestSalesButton.disabled = bridgeRequestPending;
    if (bridgeCustomerButton) bridgeCustomerButton.disabled = bridgeRequestPending;
    if (bridgeFolderButton) bridgeFolderButton.disabled = bridgeRequestPending;
    if (bridgeLaunchButton) bridgeLaunchButton.disabled = bridgeRequestPending;
    if (bridgeSalesFileInput) bridgeSalesFileInput.disabled = bridgeRequestPending;
    if (bridgeCustomerFileInput) bridgeCustomerFileInput.disabled = bridgeRequestPending;
    bridgeStatus.textContent = copy(bridgeStatusState.key, bridgeStatusState.values || {});
    bridgeStatus.classList.toggle("is-success", ["bridgeSuccess", "bridgeSalesPrepared", "bridgeTestSalesStaged", "bridgeTestSalesExisting", "bridgeCustomerPrepared", "bridgePreparedExisting", "bridgeFolderOpened", "bridgeHanbaiohLaunched"].indexOf(bridgeStatusState.key) >= 0);
    bridgeStatus.classList.toggle("is-warning", ["bridgeHanbaiohAlreadyRunning", "bridgeHanbaiohStateUnverified"].indexOf(bridgeStatusState.key) >= 0);
    bridgeStatus.classList.toggle("is-error", ["bridgeInvalidFileName", "bridgeFileMissing", "bridgeValidationFailed", "bridgeUnavailable", "bridgeTimeout", "bridgeForbidden", "bridgeFailed"].indexOf(bridgeStatusState.key) >= 0);
    updateEnrollmentStatus();
  }

  function updateEnrollmentStatus() {
    if (!enrollStatus || !enrollButton || !enrollFileInput) return;
    enrollStatus.textContent = copy(enrollmentStatusState.key, enrollmentStatusState.values || {});
    enrollStatus.classList.toggle("is-success", enrollmentStatusState.key === "enrollAccepted");
    enrollStatus.classList.toggle("is-warning", enrollmentStatusState.key === "enrollUncertain");
    enrollStatus.classList.toggle("is-error", ["enrollInvalidFile", "enrollForbidden", "enrollUnavailable"].indexOf(enrollmentStatusState.key) >= 0);
    enrollButton.disabled = enrollmentPending || enrollmentAttempted || reviewPending || reviewAttempted;
    enrollFileInput.disabled = enrollmentPending || enrollmentAttempted || reviewPending || reviewAttempted;
    updateReviewStatus();
  }

  function setEnrollmentStatus(key, values) {
    enrollmentStatusState = { key: key, values: values || null };
    updateEnrollmentStatus();
  }

  function updateReviewStatus() {
    if (!reviewStatus || !reviewButton || !reviewConfirmInput) return;
    reviewStatus.textContent = copy(reviewStatusState.key, reviewStatusState.values || {});
    reviewStatus.classList.toggle("is-success", reviewStatusState.key === "reviewApproved");
    reviewStatus.classList.toggle("is-warning", reviewStatusState.key === "reviewUncertain");
    reviewStatus.classList.toggle("is-error", ["reviewInvalidFile", "reviewForbidden", "reviewUnavailable", "reviewConflict"].indexOf(reviewStatusState.key) >= 0);
    reviewConfirmInput.disabled = enrollmentPending || reviewPending || reviewAttempted || !reviewPreviewRecord;
    reviewButton.disabled = enrollmentPending || reviewPending || reviewAttempted || !reviewPreviewRecord || !reviewConfirmInput.checked;
    updateBackupEnrollment();
    updatePilotLogin();
    updatePilotTestSale();
    updateCompanyStatus();
  }

  function setReviewStatus(key, values) {
    reviewStatusState = { key: key, values: values || null };
    updateReviewStatus();
  }

  function setBridgeStatus(key, values) {
    bridgeStatusState = { key: key, values: values || null };
    updateBridgeStatus();
  }

  function syncBridgeControls(systemAdmin) {
    if (!bridgeCard || !panelBody || !conciergeHelp) return;
    var owner = currentSettingsOwner();
    if (loginOwner !== owner) {
      cancelCompanyOperation(); companyStatusKey = "companyIdle";
      companyRows.forEach(function (row) { row.input.value = ""; });
      if (window.DcatsHanbaiohTestSalesBridge) window.DcatsHanbaiohTestSalesBridge.cancelCurrent();
      salesToken += 1;
      if (salesPending) bridgeRequestPending = false;
      salesPending = false;
      salesStatusState = { key: "salesIdle", values: null };
      loginOwner = owner;
      loginAttempted = false;
      loginStatusKey = "loginIdle";
    }
    if (systemAdmin) {
      if (!bridgeCard.parentElement) panelBody.insertBefore(bridgeCard, conciergeHelp);
      updateBridgeStatus();
      return;
    }
    bridgeRequestToken += 1;
    cancelCompanyOperation();
    if (window.DcatsHanbaiohTestSalesBridge) window.DcatsHanbaiohTestSalesBridge.cancelCurrent();
    loginToken += 1;
    salesToken += 1;
    if (salesPending) salesStatusState = { key: "salesUnknown", values: null };
    salesPending = false;
    if (loginPending) loginStatusKey = "loginUnknown";
    loginPending = false;
    bridgeRequestPending = false;
    bridgeStatusState = { key: "bridgeIdle", values: null };
    enrollmentToken += 1;
    enrollmentPending = false;
    enrollmentAttempted = false;
    enrollmentStatusState = { key: "enrollIdle", values: null };
    reviewPreviewToken += 1;
    reviewToken += 1;
    reviewPreviewRecord = null;
    reviewPending = false;
    reviewAttempted = false;
    reviewStatusState = { key: "reviewIdle", values: null };
    clearBackupEnrollment();
    if (reviewConfirmInput) reviewConfirmInput.checked = false;
    if (enrollFileInput) enrollFileInput.value = "";
    if (salesFileInput) salesFileInput.value = "";
    if (bridgeSalesFileInput) bridgeSalesFileInput.value = "sales.csv";
    if (bridgeCustomerFileInput) bridgeCustomerFileInput.value = "customers.csv";
    if (bridgeCard.parentElement) bridgeCard.parentElement.removeChild(bridgeCard);
  }

  function bridgeRequestId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    if (!window.crypto || typeof window.crypto.getRandomValues !== "function") throw new Error("secure_random_unavailable");
    var values = new Uint32Array(4);
    window.crypto.getRandomValues(values);
    return Array.prototype.map.call(values, function (value) { return value.toString(16).padStart(8, "0"); }).join("-");
  }

  function bridgeResponse(request, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var settled = false;
      var timeout = window.setTimeout(function () {
        if (settled) return;
        settled = true;
        window.removeEventListener("message", onMessage);
        var error = new Error("bridge_timeout");
        error.code = "BRIDGE_TIMEOUT";
        reject(error);
      }, timeoutMs || 10000);
      function onMessage(event) {
        if (event.source !== window || event.origin !== window.location.origin) return;
        var message = event.data;
        if (!message || message.channel !== "dcats-hanbaioh25-bridge-v1" || message.type !== "response") return;
        if (!message.response || message.response.id !== request.id) return;
        settled = true;
        window.clearTimeout(timeout);
        window.removeEventListener("message", onMessage);
        resolve(message.response);
      }
      window.addEventListener("message", onMessage);
      window.postMessage({ channel: "dcats-hanbaioh25-bridge-v1", type: "request", request: request }, window.location.origin);
    });
  }

  function bridgeFailureStatus(error, command) {
    var code = String(error && error.code || "");
    var message = String(error && error.message || "");
    var status = Number(error && error.context && error.context.status || error && error.status || 0);
    if (status === 401 || status === 403 || /system_admin|required|forbidden/i.test(message)) return { key: "bridgeForbidden" };
    if (command === "launch_hanbaioh25" && code === "HANBAIOH_LOCAL_SESSION_UNVERIFIED") return { key: "bridgeHanbaiohStateUnverified" };
    if (code === "BRIDGE_TIMEOUT") return { key: "bridgeTimeout" };
    if (["EXTENSION_UNAVAILABLE", "NATIVE_HOST_UNAVAILABLE"].indexOf(code) >= 0) return { key: "bridgeUnavailable" };
    if (code === "CSV_VALIDATION_FAILED") {
      var errors = error && error.validation && Array.isArray(error.validation.errors) ? error.validation.errors : [];
      var detail = errors[0] && errors[0].message ? String(errors[0].message) : copy("bridgeFailed");
      return { key: "bridgeValidationFailed", values: { detail: detail } };
    }
    if (/ENOENT|no such file|cannot find|見つかりません/i.test(message)) return { key: "bridgeFileMissing" };
    return { key: "bridgeFailed" };
  }

  async function readOwnEnrollmentFile(file) {
    if (!file || !file.name.endsWith(".enrollment.json") || file.size < 1 || file.size > 4096) return null;
    var record;
    try {
      record = JSON.parse(await file.text());
    } catch (error) {
      return null;
    }
    if (!record || typeof record !== "object" || Array.isArray(record) ||
        Object.keys(record).sort().join(",") !== "actor_id,device_id,public_key_sha256,public_key_spki" ||
        record.actor_id !== currentSettingsOwner() ||
        typeof record.device_id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(record.device_id) ||
        typeof record.public_key_sha256 !== "string" ||
        !/^[0-9a-f]{64}$/.test(record.public_key_sha256) ||
        typeof record.public_key_spki !== "string" ||
        record.public_key_spki.length < 200 || record.public_key_spki.length > 1600 ||
        !record.public_key_spki.startsWith("-----BEGIN PUBLIC KEY-----\n")) {
      return null;
    }
    return record;
  }

  async function previewPendingDeviceReview() {
    cancelCompanyOperation();
    clearBackupEnrollment();
    var token = ++reviewPreviewToken;
    reviewPreviewRecord = null;
    if (reviewConfirmInput) reviewConfirmInput.checked = false;
    setReviewStatus("reviewIdle");
    if (!isSystemAdminSession()) return;
    var file = enrollFileInput && enrollFileInput.files && enrollFileInput.files[0];
    var record = await readOwnEnrollmentFile(file);
    if (token !== reviewPreviewToken || !isSystemAdminSession()) return;
    if (!record) {
      if (file) setReviewStatus("reviewInvalidFile");
      return;
    }
    reviewPreviewRecord = record;
    setReviewStatus("reviewReady", { device: record.device_id, fingerprint: record.public_key_sha256 });
  }

  async function submitPendingDeviceEnrollment() {
    if (!isSystemAdminSession() || enrollmentPending || enrollmentAttempted || reviewPending || reviewAttempted) return;
    var file = enrollFileInput && enrollFileInput.files && enrollFileInput.files[0];
    var token = ++enrollmentToken;
    enrollmentPending = true;
    updateEnrollmentStatus();
    var record = await readOwnEnrollmentFile(file);
    if (token !== enrollmentToken || !isSystemAdminSession()) return;
    if (!record || file !== enrollFileInput.files[0]) {
      enrollmentPending = false;
      setEnrollmentStatus("enrollInvalidFile");
      return;
    }
    var api = window.DcatsHanbaiohEnrollmentApi;
    if (window.DcatsQaSalesTrial) api = window.DcatsQaSalesTrial.select(record, api);
    if (!api || typeof api.submitPending !== "function") {
      enrollmentPending = false;
      setEnrollmentStatus("enrollUnavailable");
      return;
    }
    enrollmentAttempted = true;
    setEnrollmentStatus("enrollWorking");
    try {
      var result = await api.submitPending(record);
      if (token !== enrollmentToken || !isSystemAdminSession()) return;
      if (result && result.error) {
        var status = Number(result.error.context && result.error.context.status || result.error.status || 0);
        setEnrollmentStatus(status === 401 || status === 403 ? "enrollForbidden" : status === 503 ? "enrollUnavailable" : "enrollUncertain");
        return;
      }
      if (!result || !result.data || result.data.ok !== true ||
          result.data.status !== "pending" || result.data.device_id !== record.device_id) {
        setEnrollmentStatus("enrollUncertain");
        return;
      }
      setEnrollmentStatus("enrollAccepted", {
        device: record.device_id,
        fingerprint: record.public_key_sha256
      });
    } catch (error) {
      if (token === enrollmentToken && isSystemAdminSession()) setEnrollmentStatus("enrollUncertain");
    } finally {
      if (token === enrollmentToken) {
        enrollmentPending = false;
        updateEnrollmentStatus();
      }
    }
  }

  async function submitDeviceApproval() {
    if (!isSystemAdminSession() || enrollmentPending || reviewPending || reviewAttempted ||
        !reviewPreviewRecord || !reviewConfirmInput || !reviewConfirmInput.checked) return;
    var record = reviewPreviewRecord;
    var api = window.DcatsHanbaiohReviewApi;
    if (window.DcatsQaSalesTrial) api = window.DcatsQaSalesTrial.select(record, api);
    if (!api || typeof api.approvePending !== "function") {
      setReviewStatus("reviewUnavailable");
      return;
    }
    var token = ++reviewToken;
    reviewPending = true;
    reviewAttempted = true;
    setReviewStatus("reviewWorking");
    updateEnrollmentStatus();
    try {
      var result = await api.approvePending(record);
      if (token !== reviewToken || !isSystemAdminSession()) return;
      if (result && result.error) {
        var status = Number(result.error.context && result.error.context.status || result.error.status || 0);
        setReviewStatus(status === 401 || status === 403 ? "reviewForbidden" :
          status === 409 ? "reviewConflict" : status === 503 ? "reviewUnavailable" : "reviewUncertain");
        return;
      }
      if (!result || !result.data || result.data.ok !== true ||
          result.data.status !== "approved" || result.data.device_id !== record.device_id) {
        setReviewStatus("reviewUncertain");
        return;
      }
      setReviewStatus("reviewApproved", { device: record.device_id });
    } catch (error) {
      if (token === reviewToken && isSystemAdminSession()) setReviewStatus("reviewUncertain");
    } finally {
      if (token === reviewToken) {
        reviewPending = false;
        updateEnrollmentStatus();
      }
    }
  }

  function updateBackupEnrollment() {
    if (!backupIssueButton || !backupTicketInput || !backupCopyButton || !backupStatus) return;
    backupTicketInput.value = backupTicket;
    backupTicketInput.hidden = !backupTicket;
    backupIssueButton.disabled = backupPending || !!backupTicket || enrollmentPending || reviewPending ||
      !reviewPreviewRecord || reviewPreviewRecord.actor_id !== currentSettingsOwner();
    backupCopyButton.disabled = !backupTicket || Date.now() >= backupExpiresAt;
    backupStatus.textContent = copy(backupStatusKey);
    backupStatus.classList.toggle("is-success", ["backupReady", "backupCopied"].indexOf(backupStatusKey) >= 0);
    backupStatus.classList.toggle("is-error", ["backupUnavailable", "backupForbidden", "backupCopyFailed"].indexOf(backupStatusKey) >= 0);
  }

  // Never persist tickets. Closing, changing actor/file, or expiry clears both
  // the DOM and memory, and invalidates any outstanding asynchronous request.
  function clearBackupEnrollment(statusKey) {
    backupToken += 1;
    backupPending = false;
    backupTicket = "";
    backupTicketActor = "";
    backupExpiresAt = 0;
    if (backupExpiryTimer) clearTimeout(backupExpiryTimer);
    backupExpiryTimer = null;
    backupStatusKey = statusKey || "backupIdle";
    updateBackupEnrollment();
  }

  async function issueBackupEnrollment() {
    if (!isSystemAdminSession() || backupPending || backupTicket || enrollmentPending || reviewPending || !reviewPreviewRecord) return;
    var record = reviewPreviewRecord;
    var actor = currentSettingsOwner();
    if (record.actor_id !== actor) return;
    var api = window.DcatsHanbaiohBackupEnrollmentApi;
    if (!api || typeof api.issue !== "function") {
      backupStatusKey = "backupUnavailable";
      updateBackupEnrollment();
      return;
    }
    var token = ++backupToken;
    backupPending = true;
    backupStatusKey = "backupWorking";
    updateBackupEnrollment();
    try {
      if (!await checkIntegrationBeforeOperation("setup", function () {
        return token === backupToken && isSystemAdminSession() && actor === currentSettingsOwner() && record === reviewPreviewRecord;
      }, record)) { if (token === backupToken) backupStatusKey = "backupUnavailable"; return; }
      var result = await api.issue(record);
      if (token !== backupToken || !isSystemAdminSession() || currentSettingsOwner() !== actor) return;
      if (result && result.error) {
        var status = Number(result.error.context && result.error.context.status || result.error.status || 0);
        backupStatusKey = status === 401 || status === 403 ? "backupForbidden" : "backupUnavailable";
        return;
      }
      var data = result && result.data;
      var expiresAt = data && Date.parse(data.expires_at);
      if (!data || data.ok !== true || data.device_id !== record.device_id ||
          typeof data.capability !== "string" || data.capability.length > 4096 ||
          !/^v2\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{86}$/.test(data.capability) ||
          !Number.isFinite(expiresAt) || expiresAt <= Date.now() || expiresAt > Date.now() + 61000) {
        backupStatusKey = "backupUnavailable";
        return;
      }
      backupTicket = data.capability;
      backupTicketActor = actor;
      backupExpiresAt = expiresAt;
      backupStatusKey = "backupReady";
      backupExpiryTimer = setTimeout(function () {
        clearBackupEnrollment("backupExpired");
      }, Math.max(1, expiresAt - Date.now()));
    } catch (error) {
      if (token === backupToken) backupStatusKey = "backupUnavailable";
    } finally {
      if (token === backupToken) {
        backupPending = false;
        updateBackupEnrollment();
      }
    }
  }

  async function copyBackupEnrollment() {
    if (!isSystemAdminSession() || !backupTicket || currentSettingsOwner() !== backupTicketActor || Date.now() >= backupExpiresAt) {
      clearBackupEnrollment("backupExpired");
      return;
    }
    var token = backupToken;
    try {
      if (!window.navigator.clipboard || typeof window.navigator.clipboard.writeText !== "function") throw new Error("copy_unavailable");
      await window.navigator.clipboard.writeText(backupTicket);
      if (token === backupToken) backupStatusKey = "backupCopied";
    } catch (error) {
      if (token === backupToken) backupStatusKey = "backupCopyFailed";
    }
    updateBackupEnrollment();
  }

  async function checkIntegrationBeforeOperation(feature, isCurrent, record) {
    if (typeof window.ensureDcatsIntegrationBeforeAction !== "function" || !isCurrent()) return false;
    var result = await window.ensureDcatsIntegrationBeforeAction(feature, isCurrent, record);
    return isCurrent() && result && result.ok === true;
  }

  async function runWindowsBridgeRequest(command, args, workingKey) {
    if (!isSystemAdminSession() || bridgeRequestPending) return;
    var bridgeApi = window.DcatsBridgeApi;
    if (!bridgeApi || typeof bridgeApi.issueCapability !== "function") {
      setBridgeStatus("bridgeFailed");
      playExternalState("failed", 2600);
      return;
    }

    var token = ++bridgeRequestToken, actor = currentSettingsOwner();
    bridgeRequestPending = true;
    setBridgeStatus(workingKey);
    playExternalState("working", 10000);
    try {
      if (!await checkIntegrationBeforeOperation("setup", function () {
        return token === bridgeRequestToken && isSystemAdminSession() && actor === currentSettingsOwner();
      })) { if (token === bridgeRequestToken) setBridgeStatus("bridgeFailed"); return; }
      var request = { id: bridgeRequestId(), command: command };
      if (args) request.args = args;
      var issued = await bridgeApi.issueCapability(request);
      if (issued && issued.error) throw issued.error;
      if (!issued || !issued.data || issued.data.ok !== true || typeof issued.data.capability !== "string") {
        throw new Error("invalid_capability_response");
      }
      request.capability = issued.data.capability;
      var response = await bridgeResponse(request);
      if (!response || response.ok !== true) {
        var responseError = new Error(response && response.error && response.error.message || "bridge_request_failed");
        responseError.code = response && response.error && response.error.code || "BRIDGE_REQUEST_FAILED";
        responseError.validation = response && response.error && response.error.validation;
        throw responseError;
      }
      if (token !== bridgeRequestToken || !isSystemAdminSession()) return;
      var statusKey;
      var statusValues;
      if (command === "stage_test_company_sales_import") {
        var stage = response.data && response.data.stage || {};
        if (salesFileInput) salesFileInput.value = String(stage.fileName || "");
        statusKey = response.data && response.data.reused === true ? "bridgeTestSalesExisting" : "bridgeTestSalesStaged";
        statusValues = { file: String(stage.fileName || ""), company: String(stage.testCompanyName || "") };
      } else if (command === "open_test_company_import_folder") {
        statusKey = "bridgeFolderOpened";
        statusValues = {};
      } else if (command === "launch_hanbaioh25") {
        statusKey = response.data && response.data.alreadyRunning === true ? "bridgeHanbaiohAlreadyRunning" : "bridgeHanbaiohLaunched";
        statusValues = {};
      } else if (command === "get_hanbaioh_queue_status") {
        var jobs = response.data && Array.isArray(response.data.jobs) ? response.data.jobs : [];
        var counts = response.data && response.data.counts && typeof response.data.counts === "object" ? response.data.counts : null;
        var jobCount = counts ? Object.keys(counts).reduce(function (total, key) {
          var value = Number(counts[key]);
          return total + (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
        }, 0) : jobs.length;
        statusKey = "bridgeSuccess";
        statusValues = { count: jobCount };
      } else if (response.data && response.data.reused === true) {
        statusKey = "bridgePreparedExisting";
        statusValues = {};
      } else {
        var validation = response.data && response.data.validation || {};
        var summary = validation.summary || {};
        statusKey = command === "prepare_sales_import" ? "bridgeSalesPrepared" : "bridgeCustomerPrepared";
        statusValues = command === "prepare_sales_import"
          ? { rows: Number(summary.rowCount || 0), slips: Number(summary.slipCount || 0), warnings: Array.isArray(validation.warnings) ? validation.warnings.length : 0 }
          : { rows: Number(summary.rowCount || 0), customers: Number(summary.uniqueCustomerCount || 0), warnings: Array.isArray(validation.warnings) ? validation.warnings.length : 0 };
      }
      setBridgeStatus(statusKey, statusValues);
      showBubble(copy(statusKey === "bridgeHanbaiohAlreadyRunning" ? "bridgeHanbaiohAlreadyRunningBubble" : statusKey, statusValues), 4200);
      playExternalState(statusKey === "bridgeHanbaiohAlreadyRunning" ? "review" : "success", 2200);
    } catch (error) {
      if (token !== bridgeRequestToken || !isSystemAdminSession()) return;
      var failure = bridgeFailureStatus(error, command);
      setBridgeStatus(failure.key, failure.values);
      var localStateUnknown = failure.key === "bridgeHanbaiohStateUnverified";
      showBubble(copy(localStateUnknown ? "bridgeHanbaiohStateUnverifiedBubble" : failure.key, failure.values || {}), 4200);
      playExternalState(localStateUnknown ? "review" : "failed", 2600);
    } finally {
      if (token === bridgeRequestToken) {
        bridgeRequestPending = false;
        updateBridgeStatus();
      }
    }
  }

  function updatePilotLogin() {
    if (!loginButton || !loginStatus) return;
    loginButton.disabled = loginAttempted || loginPending || bridgeRequestPending || !reviewPreviewRecord;
    loginStatus.textContent = copy(loginStatusKey);
    loginStatus.classList.toggle("is-success", loginStatusKey === "loginVerified");
    loginStatus.classList.toggle("is-warning", ["loginUnknown", "loginAlreadyRunning", "loginTargetMismatch"].indexOf(loginStatusKey) >= 0);
    loginStatus.classList.toggle("is-error", ["loginUnavailable", "loginForbidden", "loginRefused", "loginRefused1006"].indexOf(loginStatusKey) >= 0);
  }

  function updatePilotTestSale() {
    if (!salesButton || !salesStatus) return;
    salesButton.disabled = salesPending || bridgeRequestPending || !reviewPreviewRecord ||
      reviewPreviewRecord.actor_id !== currentSettingsOwner() ||
      !!(window.DcatsHanbaiohTestSalesBridge && window.DcatsHanbaiohTestSalesBridge.wasAttempted(
        reviewPreviewRecord, String(salesFileInput.value || "").trim()));
    salesFileInput.disabled = salesPending || bridgeRequestPending;
    salesStatus.textContent = copy(salesStatusState.key, salesStatusState.values || {});
    salesStatus.classList.toggle("is-success", ["salesVerified", "salesPresent"].indexOf(salesStatusState.key) >= 0);
    salesStatus.classList.toggle("is-warning", ["salesStopped", "salesUnknown"].indexOf(salesStatusState.key) >= 0);
  }

  async function runPilotTestSale() {
    if (!isSystemAdminSession() || salesPending || bridgeRequestPending || !reviewPreviewRecord) return;
    var fileName = String(salesFileInput.value || "").trim();
    if (!/^hanbaioh-sales-test-9\d{5}-[0-9a-f]{12}-55\.csv$/.test(fileName)) {
      salesStatusState = { key: "salesInvalidFile", values: null }; updatePilotTestSale(); return;
    }
    var record = reviewPreviewRecord;
    var token = ++salesToken;
    salesPending = true; bridgeRequestPending = true;
    salesStatusState = { key: "salesWorking", values: null };
    updateBridgeStatus(); updatePilotLogin(); updatePilotTestSale();
    try {
      if (!await checkIntegrationBeforeOperation("setup", function () { return token === salesToken && isSystemAdminSession() &&
          record.actor_id === currentSettingsOwner() && record === reviewPreviewRecord; }, record)) {
        if (token === salesToken) salesStatusState = { key: "salesStopped", values: { code: "INTEGRATION_SETUP_REQUIRED" } }; return;
      }
      var data = await window.DcatsHanbaiohTestSalesBridge.importOnce({
        record: record, fileName: fileName,
        isCurrent: function () { return token === salesToken && isSystemAdminSession() &&
          record.actor_id === currentSettingsOwner() && record === reviewPreviewRecord; },
      });
      if (token !== salesToken || !isSystemAdminSession()) return;
      if (data && ["import_verified", "already_present"].indexOf(data.status) >= 0 &&
          data.slipNumber === /^hanbaioh-sales-test-(9\d{5})-/.exec(fileName)[1]) {
        salesStatusState = { key: data.status === "import_verified" ? "salesVerified" : "salesPresent", values: { slip: data.slipNumber } };
      } else if (data && data.status === "stopped" && typeof data.code === "string" && /^[A-Z_]{1,80}$/.test(data.code)) {
        salesStatusState = { key: "salesStopped", values: { code: data.code } };
      } else { salesStatusState = { key: "salesUnknown", values: null }; }
    } catch { if (token === salesToken) salesStatusState = { key: "salesUnknown", values: null }; }
    finally {
      if (token === salesToken) {
        salesPending = false; bridgeRequestPending = false;
        updateBridgeStatus(); updatePilotLogin(); updatePilotTestSale();
      }
    }
  }

  async function runPilotLogin() {
    if (isSystemAdminSession() && lastPilotLoginReceipt && lastPilotLoginReceipt.owner === currentSettingsOwner() && lastPilotLoginReceipt.record === reviewPreviewRecord) return lastPilotLoginReceipt.data;
    if (!isSystemAdminSession() || loginAttempted || loginPending || (bridgeRequestPending && !businessPending)) return;
    if (!reviewPreviewRecord) { loginStatusKey = "loginNeedDevice"; updatePilotLogin(); return; }
    var api = window.DcatsHanbaiohLoginApi;
    if (window.DcatsQaSalesTrial) api = window.DcatsQaSalesTrial.select(reviewPreviewRecord, api);
    if (!api || typeof api.issue !== "function") { loginStatusKey = "loginUnavailable"; updatePilotLogin(); return; }
    var record = reviewPreviewRecord;
    var token = ++loginToken;
    loginPending = true;
    bridgeRequestPending = true;
    loginStatusKey = "loginWorking";
    updateBridgeStatus();
    updatePilotLogin();
    var request;
    try {
      if (!await checkIntegrationBeforeOperation("setup", function () {
        return token === loginToken && isSystemAdminSession() && record.actor_id === currentSettingsOwner() && record === reviewPreviewRecord;
      }, record)) { if (token === loginToken) loginStatusKey = "loginUnavailable"; return; }
      loginAttempted = true;
      var id = bridgeRequestId();
      var issued = await api.issue(record, id);
      if (token !== loginToken || !isSystemAdminSession() || record.actor_id !== currentSettingsOwner()) return;
      if (issued && issued.error) {
        loginStatusKey = [401,403].indexOf(Number(issued.error.status || issued.error.context && issued.error.context.status)) >= 0 ? "loginForbidden" : "loginUnavailable";
        return;
      }
      var value = issued && issued.data;
      var expiresAt = value && typeof value.expires_at === "string" &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.expires_at)
        ? Date.parse(value.expires_at) : NaN;
      if (!value || value.ok !== true || value.request_id !== id || value.device_id !== record.device_id ||
          typeof value.capability !== "string" || !value.capability.startsWith("v2.") ||
          !Number.isFinite(expiresAt) || new Date(expiresAt).toISOString() !== value.expires_at ||
          expiresAt <= Date.now() || expiresAt > Date.now() + 90000 || !value.envelope) throw new Error("invalid_login_response");
      request = { id: id, command: "login_hanbaioh25", deviceId: value.device_id, capability: value.capability, envelope: value.envelope };
      var response = await bridgeResponse(request, 100000);
      if (token !== loginToken || !isSystemAdminSession()) return;
      if (!response || response.ok !== true || response.command !== "login_hanbaioh25") throw new Error("login_unverified");
      var data = response.data;
      if (data && data.status === "ui_login_verified" && data.code === "HANBAIOH_CONTROLLED_UI_LOGIN_VERIFIED") {
        loginStatusKey = "loginVerified";
        lastPilotLoginReceipt = { owner: currentSettingsOwner(), record: record, data: Object.freeze(Object.assign({}, data)) };
      } else {
        var stops = {
          HANBAIOH_LOGIN_PILOT_DISABLED: "loginUnavailable", HANBAIOH_DEVICE_UNVERIFIED: "loginUnavailable",
          HANBAIOH_LOGIN_AUTHORIZATION_UNVERIFIED: "loginUnavailable",
          HANBAIOH_LOCAL_SESSION_PRESENT: "loginAlreadyRunning",
          HANBAIOH_NOT_INSTALLED: "loginNotInstalled", HANBAIOH_INSTALLATION_UNVERIFIED: "loginNotInstalled",
          HANBAIOH_LOGIN_TARGET_MISMATCH: "loginTargetMismatch", HANBAIOH_LOGIN_FORM_UNVERIFIED: "loginTargetMismatch",
          HANBAIOH_VENDOR_REFUSED_1006: "loginRefused1006", HANBAIOH_VENDOR_REFUSED: "loginRefused"
        };
        loginStatusKey = data && data.status === "stopped" && stops[data.code] || "loginUnknown";
      }
      showBubble(copy(loginStatusKey), 4200);
      playExternalState(loginStatusKey === "loginVerified" ? "success" : "review", 2200);
      if (loginStatusKey === "loginVerified") return lastPilotLoginReceipt.data;
    } catch (error) {
      if (token === loginToken && isSystemAdminSession()) loginStatusKey = "loginUnknown";
    } finally {
      if (request) { request.capability = ""; request.envelope = null; }
      if (token === loginToken) {
        loginPending = false;
        bridgeRequestPending = false;
        updateBridgeStatus();
        updatePilotLogin();
      }
    }
  }

  function checkWindowsBridge() {
    return runWindowsBridgeRequest("get_hanbaioh_queue_status", null, "bridgeWorking");
  }

  function cancelCompanyOperation() {
    companyToken += 1;
    if (window.DcatsHanbaiohCompanyBridge) window.DcatsHanbaiohCompanyBridge.cancelCurrent();
    if (companyPending) bridgeRequestPending = false;
    companyPending = false;
  }

  function updateCompanyStatus() {
    if (!companyStatus) return;
    var bridge = window.DcatsHanbaiohCompanyBridge;
    var ready = !!reviewPreviewRecord && reviewPreviewRecord.actor_id === currentSettingsOwner();
    companyLoginButton.disabled = bridgeRequestPending || !ready || !bridge || bridge.wasLoginAttempted(reviewPreviewRecord);
    companyRows.forEach(function (row) {
      row.input.disabled = bridgeRequestPending;
      row.button.disabled = bridgeRequestPending || !ready || !bridge || !row.input.files || !row.input.files[0];
    });
    companyStatus.textContent = copy(companyStatusKey);
    companyStatus.classList.toggle("is-success", companyStatusKey === "companyLoginVerified");
    companyStatus.classList.toggle("is-warning", ["companyPrepared", "companyUnverified"].indexOf(companyStatusKey) >= 0);
  }

  async function runCompanyOperation(category, file) {
    var bridge = window.DcatsHanbaiohCompanyBridge;
    if (!isSystemAdminSession() || bridgeRequestPending || !reviewPreviewRecord || !bridge) return;
    var record = reviewPreviewRecord, actor = currentSettingsOwner(), token = ++companyToken;
    if (record.actor_id !== actor) return;
    companyPending = true; bridgeRequestPending = true; companyStatusKey = "companyWorking"; updateBridgeStatus();
    try {
      var options = { record: record, category: category, file: file,
        isCurrent: function () { return token === companyToken && isSystemAdminSession() && actor === currentSettingsOwner() && record === reviewPreviewRecord; } };
      if (!await checkIntegrationBeforeOperation(category === "account" ? "login" : "prepare", options.isCurrent, record)) {
        if (options.isCurrent()) companyStatusKey = "companyUnverified"; return;
      }
      var result = category === "account" ? await bridge.loginOnce(options) : await bridge.prepareCsv(options);
      if (!options.isCurrent()) return;
      companyStatusKey = result.status === "login_verified" ? "companyLoginVerified" : result.status === "prepared" ? "companyPrepared" : "companyUnverified";
    } catch { if (token === companyToken) companyStatusKey = "companyUnverified"; }
    finally {
      if (token === companyToken) { companyPending = false; bridgeRequestPending = false; updateBridgeStatus(); }
    }
  }

  function prepareWindowsBridgeCsv(command, value) {
    var fileName = String(value || "").trim();
    if (!fileName || fileName.length > 200 || /[\\/:]/.test(fileName) || !/\.csv$/i.test(fileName)) {
      setBridgeStatus("bridgeInvalidFileName");
      showBubble(copy("bridgeInvalidFileName"), 3600);
      playExternalState("failed", 2200);
      return;
    }
    var workingKey = command === "prepare_sales_import" ? "bridgeSalesWorking" : command === "stage_test_company_sales_import" ? "bridgeTestSalesWorking" : "bridgeCustomerWorking";
    return runWindowsBridgeRequest(command, { fileName: fileName }, workingKey);
  }

  async function toggleFloatingWindow() {
    if (!isSystemAdminSession() || floatingRequestPending) return;
    if (isFloatingWindowOpen()) {
      restoreFromFloatingWindow(floatingWindow, true);
      return;
    }
    if (!supportsFloatingWindow()) {
      updateFloatingControls("floatingUnsupported");
      return;
    }

    floatingRequestPending = true;
    updateFloatingControls("floatingOpening");
    try {
      var requestedWindow = await window.documentPictureInPicture.requestWindow({ width: 360, height: 420 });
      if (!isSystemAdminSession()) {
        requestedWindow.close();
        floatingRequestPending = false;
        updateFloatingControls();
        return;
      }

      floatingWindow = requestedWindow;
      configureFloatingDocument(requestedWindow.document);
      requestedWindow.addEventListener("pagehide", function () {
        restoreFromFloatingWindow(requestedWindow, false);
      }, { once: true });
      requestedWindow.addEventListener("resize", scheduleViewportSync, { passive: true });
      bindQuestionViewport(requestedWindow, true);
      requestedWindow.document.addEventListener("keydown", onPresentationKeyDown);
      requestedWindow.document.addEventListener("pointerdown", onPresentationPointerDown, { passive: true });
      requestedWindow.document.addEventListener("pointermove", onPointerMove, { passive: true });
      requestedWindow.document.addEventListener("visibilitychange", syncRunningState);
      bindDragSurface(requestedWindow.document);

      if (panelOpen) closePanel(false);
      undockLauncher();
      root.classList.add("is-floating");
      requestedWindow.document.body.appendChild(root);
      floatingRequestPending = false;
      updateFloatingControls("floatingActive");
      parkAtSafeCorner();
      syncRunningState();
    } catch (error) {
      floatingWindow = null;
      floatingRequestPending = false;
      updateFloatingControls("floatingFailed");
    }
  }

  function configureFloatingDocument(floatingDocument) {
    floatingDocument.title = copy("rootLabel");
    floatingDocument.documentElement.lang = document.documentElement.lang || "ja";
    floatingDocument.documentElement.classList.add("dcats-concierge-floating-document");
    floatingDocument.body.classList.add("dcats-concierge-floating-body");

    var viewport = floatingDocument.createElement("meta");
    viewport.setAttribute("name", "viewport");
    viewport.setAttribute("content", "width=device-width, initial-scale=1.0");
    floatingDocument.head.appendChild(viewport);

    var sourceStylesheet = document.querySelector('link[href*="assets/concierge-pet/concierge-pet.css"]');
    var stylesheet = floatingDocument.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = sourceStylesheet && sourceStylesheet.href
      ? sourceStylesheet.href
      : new URL("assets/concierge-pet/concierge-pet.css", document.baseURI).href;
    stylesheet.addEventListener("load", scheduleViewportSync, { once: true });
    floatingDocument.head.appendChild(stylesheet);
  }

  function restoreFromFloatingWindow(targetWindow, closeWindow) {
    if (!targetWindow || floatingWindow !== targetWindow) return;
    bindQuestionViewport(targetWindow, false);
    cancelLayoutFrame();
    floatingWindow = null;
    floatingRequestPending = false;
    if (root.ownerDocument !== document) document.body.appendChild(root);
    if (panelOpen) closePanel(false);
    root.classList.remove("is-floating");
    dockLauncher();
    updateFloatingControls();
    if (closeWindow && !targetWindow.closed) targetWindow.close();
    if (visible) {
      parkAtSafeCorner();
      syncRunningState();
    }
  }

  function observeScreens() {
    var screens = document.querySelectorAll(".screen");
    if (!screens.length || typeof MutationObserver !== "function") return;
    var observer = new MutationObserver(syncVisibility);
    screens.forEach(function (screen) { observer.observe(screen, { attributes: true, attributeFilter: ["class", "hidden"] }); });
  }

  function activeScreenName() {
    var active = document.querySelector(".screen.active");
    if (!active || !active.id || active.id.indexOf("screen-") !== 0) return "";
    return active.id.slice(7);
  }

  function undockLauncher() {
    if (!launcher || !root) return;
    launcher.classList.remove("is-header-docked");
    if (launcher.parentNode !== root) root.appendChild(launcher);
  }

  function dockLauncher() {
    if (!launcher || isFloatingWindowOpen()) return;
    var activeScreen = document.querySelector(".screen.active");
    var dock = activeScreen && typeof activeScreen.querySelector === "function"
      ? activeScreen.querySelector(".page-header-right")
      : null;
    if (!dock) {
      undockLauncher();
      return;
    }
    launcher.classList.add("is-header-docked");
    if (launcher.parentNode !== dock) dock.insertBefore(launcher, dock.firstChild);
  }

  function syncVisibility() {
    syncSettingsOwner();
    var screen = activeScreenName();
    var dedicatedPrintStation = new URLSearchParams(window.location.search).has("dcats_print_station");
    var systemAdmin = isSystemAdminSession();
    visible = systemAdmin && !!screen && !EXCLUDED_SCREENS[screen] && !dedicatedPrintStation;
    syncAiControls(systemAdmin && visible);
    syncBridgeControls(systemAdmin && visible);
    if (isFloatingWindowOpen() && (!systemAdmin || EXCLUDED_SCREENS[screen] || dedicatedPrintStation)) {
      restoreFromFloatingWindow(floatingWindow, true);
    }
    if (!systemAdmin && panelOpen) {
      panelOpen = false;
      panelView = "settings";
      panel.hidden = true;
      panelReturnFocus = null;
      syncPanelPresentation();
    }
    if (!isFloatingWindowOpen()) dockLauncher();
    root.hidden = !visible;
    launcher.hidden = !visible;
    syncRunningState();
  }

  function isReducedMotion() {
    return !!(reduceMotionQuery && reduceMotionQuery.matches);
  }

  function refreshCopy() {
    if (!root) return;
    root.setAttribute("aria-label", copy("rootLabel"));
    if (isFloatingWindowOpen()) {
      floatingWindow.document.title = copy("rootLabel");
      floatingWindow.document.documentElement.lang = document.documentElement.lang || "ja";
    }
    root.querySelectorAll("[data-concierge-copy]").forEach(function (element) {
      element.textContent = copy(element.dataset.conciergeCopy);
    });
    applySettings();
    syncPanelPresentation();
    updateFloatingControls();
    updateAiStatus();
    if (requestUi) requestUi.sync();
    updateBridgeStatus();
  }

  function applySettings() {
    var name = petName(settings.character);
    sprite.classList.remove("is-suzuto", "is-rinna");
    sprite.classList.add(PETS[settings.character].className);
    root.classList.toggle("is-off", settings.mode === "off");
    root.classList.toggle("is-front-desk", settings.mode === "fixed");
    hitTarget.setAttribute("aria-label", copy("openQuestion", { name: name }));
    launcher.setAttribute("aria-label", copy("openSettings", { name: name }));
    launcherLabel.textContent = settings.mode === "off" ? copy("launcherOff") : name;
    characterButtons.forEach(function (button) { button.setAttribute("aria-pressed", String(button.dataset.value === settings.character)); });
    modeButtons.forEach(function (button) { button.setAttribute("aria-pressed", String(button.dataset.value === settings.mode)); });
    syncPanelPresentation();
    updateFloatingControls();
  }

  function syncPanelPresentation() {
    if (!panel || !panelTitle || !panelClose || !hitTarget || !launcher) return;
    var questionView = panelOpen && panelView === "question";
    root.classList.toggle("is-question-open", questionView);
    panel.classList.toggle("is-question-view", questionView);
    panelTitle.textContent = questionView
      ? copy("questionTitle", { name: petName(settings.character) })
      : copy("settingsTitle");
    panelClose.setAttribute("aria-label", copy(questionView ? "closeQuestion" : "closeSettings"));
    panelHead.setAttribute("tabindex", questionView ? "0" : "-1");
    panelHead.title = questionView ? copy("moveQuestion") : "";
    if (questionView) panelHead.setAttribute("aria-label", copy("moveQuestion"));
    else panelHead.removeAttribute("aria-label");
    hitTarget.setAttribute("aria-expanded", String(questionView));
    launcher.setAttribute("aria-expanded", String(panelOpen && panelView === "settings"));
    syncQuestionAnswerMode();
    if (!questionView) clearQuestionPlacement();
  }

  function syncQuestionAnswerMode() {
    if (!panel || !panelAnswerToggle) return;
    var available = panelOpen && panelView === "question" && isSystemAdminSession() &&
      aiAnswer && !aiAnswer.hidden && !!aiAnswer.textContent && !(requestUi && requestUi.pending());
    if (!available) questionAnswerOnly = false;
    panel.classList.toggle("is-answer-only", questionAnswerOnly);
    panelAnswerToggle.hidden = !available;
    panelAnswerToggle.disabled = aiRequestPending || aiImagePending || aiOrderPending || aiScreenPending;
    panelAnswerToggle.textContent = copy(questionAnswerOnly ? "showQuestion" : "answerOnly");
    panelAnswerToggle.setAttribute("aria-expanded", String(!questionAnswerOnly));
    panelAnswerToggle.setAttribute("aria-controls", "dcats-concierge-ai-question");
    if (panelOpen && panelView === "question") {
      panelTitle.textContent = copy(questionAnswerOnly ? "answerTitle" : "questionTitle", { name: petName(settings.character) });
    }
    if (aiAnsweredQuestion) {
      aiAnsweredQuestion.hidden = !questionAnswerOnly;
      aiAnsweredQuestionText.textContent = questionAnswerOnly ? aiLastQuestion : "";
    }
  }

  function setQuestionAnswerOnly(enabled) {
    endQuestionDrag();
    questionAnswerOnly = !!enabled;
    syncQuestionAnswerMode();
    // Keep the user's location, but remeasure size when switching between reading and composing.
    if (questionPosition) questionPosition = { x: questionPosition.x, y: questionPosition.y };
    questionMeasureKey = "";
    if (panelBody) panelBody.scrollTop = 0;
    syncQuestionPlacement();
  }

  function bindQuestionViewport(targetWindow, enabled) {
    var viewport = targetWindow.visualViewport;
    if (!viewport) return;
    var method = enabled ? "addEventListener" : "removeEventListener";
    viewport[method]("resize", syncQuestionPlacement, { passive: true });
    viewport[method]("scroll", syncQuestionPlacement, { passive: true });
  }

  function clearQuestionPlacement() {
    endQuestionDrag();
    questionPosition = null;
    if (!panel || !questionTail) return;
    panel.classList.remove("is-question-anchored", "is-compact-question", "is-question-detached");
    if (questionPanelAnimation) questionPanelAnimation.cancel();
    if (questionTailAnimation) questionTailAnimation.cancel();
    questionPanelAnimation = questionTailAnimation = null;
    questionMeasureKey = questionPanelLayoutKey = questionTailLayoutKey = "";
    questionTail.hidden = true;
  }

  // Pin layout through the same CSP-compatible Web Animations surface as the character.
  function holdQuestionLayout(element, previous, values) {
    var next = element.animate([values, values], { duration: 1, fill: "forwards" });
    next.pause();
    next.currentTime = 1;
    if (previous) previous.cancel();
    return next;
  }

  function canMoveQuestion() {
    return panelOpen && panelView === "question" && visible && !isPresentationHidden() && isSystemAdminSession();
  }

  function onQuestionPointerDown(event) {
    if (!canMoveQuestion() || questionDragState || event.isPrimary === false ||
        Number.isFinite(event.button) && event.button !== 0 || !panelHead.contains(event.target) || panelClose.contains(event.target) || panelAnswerToggle.contains(event.target)) return;
    var clientX = Number(event.clientX), clientY = Number(event.clientY);
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    var rect = panel.getBoundingClientRect();
    questionDragState = { pointerId: event.pointerId, startX: clientX, startY: clientY,
      x: rect.left, y: rect.top, width: rect.width, height: rect.height, owner: currentSettingsOwner(), document: panel.ownerDocument };
    panelHead.focus({ preventScroll: true });
    if (event.preventDefault) event.preventDefault();
    if (panelHead.setPointerCapture && event.pointerId != null) {
      try { panelHead.setPointerCapture(event.pointerId); } catch (error) { /* Synthetic pointers may not capture. */ }
    }
  }

  function onQuestionPointerMove(event) {
    if (!questionDragState || event.pointerId !== questionDragState.pointerId) return;
    if (!canMoveQuestion() || currentSettingsOwner() !== questionDragState.owner || panel.ownerDocument !== questionDragState.document) {
      endQuestionDrag();
      return;
    }
    var dx = Number(event.clientX) - questionDragState.startX, dy = Number(event.clientY) - questionDragState.startY;
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) < 5 && !questionDragState.moved) return;
    questionDragState.moved = true;
    if (event.preventDefault) event.preventDefault();
    questionPosition = { x: questionDragState.x + dx, y: questionDragState.y + dy, width: questionDragState.width, height: questionDragState.height };
    panel.classList.add("is-question-dragging");
    syncQuestionPlacement();
  }

  function onQuestionPointerEnd(event) {
    if (questionDragState && event.pointerId === questionDragState.pointerId) endQuestionDrag();
  }

  function endQuestionDrag() {
    if (!questionDragState) return;
    var pointerId = questionDragState.pointerId;
    questionDragState = null;
    panel.classList.remove("is-question-dragging");
    if (panelHead.releasePointerCapture && pointerId != null) {
      try {
        if (!panelHead.hasPointerCapture || panelHead.hasPointerCapture(pointerId)) panelHead.releasePointerCapture(pointerId);
      } catch (error) { /* Capture may already be released by the browser. */ }
    }
  }

  function onQuestionMoveKeyDown(event) {
    if (event.target !== panelHead || !canMoveQuestion() || event.altKey || event.ctrlKey || event.metaKey) return;
    var directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    var direction = directions[event.key];
    if (!direction && event.key !== "Home") return;
    event.preventDefault();
    endQuestionDrag();
    if (event.key === "Home") questionPosition = null;
    else {
      var rect = panel.getBoundingClientRect(), step = event.shiftKey ? 48 : 16;
      questionPosition = { x: rect.left + direction[0] * step, y: rect.top + direction[1] * step, width: rect.width, height: rect.height };
    }
    syncQuestionPlacement();
  }

  function syncQuestionPlacement() {
    if (!panel || !questionTail || !panelOpen || panelView !== "question" || !visible) return;
    var viewport = viewportWindow();
    var visual = viewport.visualViewport;
    var width = visual && visual.width > 0 ? visual.width : viewport.innerWidth;
    var height = visual && visual.height > 0 ? visual.height : viewport.innerHeight;
    var startX = visual ? Number(visual.offsetLeft) || 0 : 0;
    var startY = visual ? Number(visual.offsetTop) || 0 : 0;
    var margin = 12, gap = 16;
    var leftEdge = startX + margin, rightEdge = startX + width - margin;
    var topEdge = startY + margin, bottomEdge = startY + height - margin;
    var anchor = mover.getBoundingClientRect();
    var fullWidth = Math.max(1, Math.min(questionAnswerOnly ? 360 : 420, rightEdge - leftEdge));
    var rightRoom = rightEdge - anchor.right - gap;
    var leftRoom = anchor.left - gap - leftEdge;
    var aboveRoom = anchor.top - gap - topEdge;
    var belowRoom = bottomEdge - anchor.bottom - gap;
    var side = "compact";
    var panelWidth = fullWidth;
    var maxHeight = Math.max(1, bottomEdge - topEdge);
    if (questionPosition) {
      side = "manual";
      panelWidth = Math.min(fullWidth, questionPosition.width || fullWidth);
      maxHeight = Math.min(maxHeight, questionPosition.height || maxHeight);
    } else if (anchor.width > 0 && anchor.height > 0 && settings.mode !== "off") {
      if (rightRoom >= fullWidth) side = "right";
      else if (leftRoom >= fullWidth) side = "left";
      else if (Math.max(rightRoom, leftRoom) >= 300) {
        side = rightRoom >= leftRoom ? "right" : "left";
        panelWidth = side === "right" ? rightRoom : leftRoom;
      } else if (Math.max(aboveRoom, belowRoom) >= 160) {
        side = aboveRoom >= belowRoom ? "above" : "below";
        maxHeight = side === "above" ? aboveRoom : belowRoom;
      }
    }
    if (questionAnswerOnly) maxHeight = Math.min(maxHeight, Math.max(160, Math.min(360, height * .5)));
    panel.classList.add("is-question-anchored");
    panel.classList.toggle("is-question-detached", !!questionPosition);
    panel.classList.toggle("is-compact-question", side === "compact" || side === "manual" && (panelWidth < 300 || maxHeight < 200));
    var dimensions = { right: "auto", bottom: "auto", width: panelWidth + "px", maxHeight: maxHeight + "px" };
    var measureKey = JSON.stringify(dimensions);
    if (measureKey !== questionMeasureKey) {
      questionPanelAnimation = holdQuestionLayout(panel, questionPanelAnimation, dimensions);
      questionMeasureKey = measureKey;
      questionPanelLayoutKey = "";
    }
    var panelHeight = Math.min(maxHeight, panel.getBoundingClientRect().height);
    var x = side === "right" ? anchor.right + gap : side === "left" ? anchor.left - gap - panelWidth : anchor.left + anchor.width / 2 - panelWidth / 2;
    var y = side === "above" ? anchor.top - gap - panelHeight : side === "below" ? anchor.bottom + gap : anchor.bottom - panelHeight;
    if (questionPosition) { x = questionPosition.x; y = questionPosition.y; }
    x = Math.max(leftEdge, Math.min(x, rightEdge - panelWidth));
    y = Math.max(topEdge, Math.min(y, bottomEdge - panelHeight));
    if (questionPosition) { questionPosition.x = x; questionPosition.y = y; }
    dimensions.left = x + "px";
    dimensions.top = y + "px";
    var panelKey = JSON.stringify(dimensions);
    if (panelKey !== questionPanelLayoutKey) {
      questionPanelAnimation = holdQuestionLayout(panel, questionPanelAnimation, dimensions);
      questionPanelLayoutKey = panelKey;
    }
    questionTail.className = "dcats-concierge-question-tail is-" + side;
    questionTail.hidden = side === "compact" || side === "manual";
    if (side === "manual") return;
    var tailPosition;
    if (side === "right" || side === "left") {
      tailPosition = {
        left: (side === "right" ? x - 7 : x + panelWidth - 7) + "px",
        top: (Math.max(y + 28, Math.min(anchor.top + anchor.height * .3, y + panelHeight - 28)) - 7) + "px"
      };
    } else {
      tailPosition = {
        left: (Math.max(x + 28, Math.min(anchor.left + anchor.width / 2, x + panelWidth - 28)) - 7) + "px",
        top: (side === "above" ? y + panelHeight - 7 : y - 7) + "px"
      };
    }
    var tailKey = JSON.stringify(tailPosition);
    if (side !== "compact" && tailKey !== questionTailLayoutKey) {
      questionTailAnimation = holdQuestionLayout(questionTail, questionTailAnimation, tailPosition);
      questionTailLayoutKey = tailKey;
    }
  }

  function selectCharacter(character) {
    if (!isSystemAdminSession()) return;
    syncSettingsOwner();
    if (!PETS[character] || settings.character === character) return;
    settings.character = character;
    saveSettings();
    applySettings();
    showBubble(copy("switched", { name: petName(character) }), 2200);
    playExternalState("greeting", 1300);
  }

  function selectMode(mode) {
    if (!isSystemAdminSession()) return;
    syncSettingsOwner();
    if (!MODES[mode]) return;
    if (mode === "fixed") {
      stopActivity();
      parkAtSafeCorner();
    }
    settings.mode = mode;
    saveSettings();
    if (mode === "off") {
      stopActivity();
      applySettings();
      closePanel();
      syncRunningState();
      return;
    }
    applySettings();
    var modeMessageKey = {
      active: "activeMessage",
      horizontal: "horizontalMessage",
      vertical: "verticalMessage",
      fixed: "fixedMessage"
    }[mode] || "fixedMessage";
    showBubble(copy(modeMessageKey), 2200);
    closePanel();
    syncRunningState();
  }

  function openPanel(view) {
    if (!isSystemAdminSession()) return;
    var nextView = view === "question" ? "question" : "settings";
    if (panelOpen && panelView === "question" && nextView !== "question") {
      resetAiQuestion();
      panelBody.scrollTop = 0;
    }
    if (!panelOpen) panelReturnFocus = presentationDocument().activeElement;
    panelOpen = true;
    panelView = nextView;
    panel.hidden = false;
    stopActivity();
    syncPanelPresentation();
    syncRunningState();
    if (panelView === "question" && questionAnswerOnly) panelAnswerToggle.focus();
    else if (panelView === "question" && aiQuestionInput) aiQuestionInput.focus();
    else panelClose.focus();
  }

  function closePanel(restoreFocus) {
    if (!panelOpen) return;
    resetAiQuestion();
    panelBody.scrollTop = 0;
    clearBackupEnrollment();
    var focusTarget = panelReturnFocus;
    panelReturnFocus = null;
    panelOpen = false;
    panelView = "settings";
    panel.hidden = true;
    syncPanelPresentation();
    if (restoreFocus !== false) {
      if (!focusTarget || !focusTarget.isConnected || !isElementVisible(focusTarget)) focusTarget = launcher;
      focusTarget.focus();
    }
    syncRunningState();
  }

  function syncRunningState() {
    syncSalesDock();
    syncQuestionPlacement();
    if (salesDock && !salesMovementBounds(petSize())) {
      root.classList.add("has-no-safe-target");
      stopActivity();
      return;
    }
    if (!visible || isPresentationHidden() || settings.mode === "off") {
      endQuestionDrag();
      clearDragState();
      stopActivity();
      return;
    }
    if (dragState) {
      playRow("idle", Infinity);
      return;
    }
    if (panelOpen) {
      stopActivity();
      if (isReducedMotion()) showFrame(ROWS.waiting.row, 0);
      else playRow("waiting", Infinity);
      return;
    }
    if (isReducedMotion()) {
      stopActivity();
      if (settings.mode === "fixed") holdMoverAt(clampToViewport(position, petSize(), viewportWindow()));
      else parkAtSafeCorner();
      showFrame(0, 0);
      return;
    }
    if (settings.mode === "fixed") {
      stopActivity();
      root.classList.remove("has-no-safe-target");
      holdMoverAt(clampToViewport(position, petSize(), viewportWindow()));
      playRow("idle", Infinity);
      startActivity();
      return;
    }
    startActivity();
  }

  function startActivity() {
    sequenceToken += 1;
    var token = sequenceToken;
    clearActivityTimer();
    runActivityLoop(token);
  }

  function stopActivity() {
    sequenceToken += 1;
    clearActivityTimer();
    if (pointerFrameRequest != null) window.cancelAnimationFrame(pointerFrameRequest);
    pointerFrameRequest = null;
    freezeMovement();
    if (spriteAnimation) spriteAnimation.cancel();
    spriteAnimation = null;
    currentVisualKey = "";
  }

  function clearActivityTimer() {
    if (activityTimer) clearTimeout(activityTimer);
    activityTimer = null;
  }

  function delay(ms, token) {
    return new Promise(function (resolve) {
      clearActivityTimer();
      activityTimer = setTimeout(function () {
        activityTimer = null;
        resolve(token === sequenceToken);
      }, ms);
    });
  }

  async function runActivityLoop(token) {
    if (token !== sequenceToken || !canAnimate()) return;
    if (Date.now() < externalStateUntil) {
      if (await delay(220, token)) runActivityLoop(token);
      return;
    }
    if (hasBlockingDialog()) {
      root.classList.add("is-blocked");
      if (settings.mode !== "fixed") parkAtSafeCorner();
      playRow("waiting", Infinity);
      if (await delay(700, token)) runActivityLoop(token);
      return;
    }
    root.classList.remove("is-blocked");

    if (settings.mode === "fixed") {
      await runFixedActivity(token);
      return;
    }

    var target = findSafeTarget();
    if (!target) {
      root.classList.add("has-no-safe-target");
      showFrame(ROWS.idle.row, 0);
      if (await delay(3000, token)) runActivityLoop(token);
      return;
    }
    root.classList.remove("has-no-safe-target");
    var moved = await moveTo(target, token);
    if (!moved || token !== sequenceToken) return;

    playRow("idle", Infinity);
    var settle = 700 + Math.floor(Math.random() * 500);
    if (!(await delay(settle, token))) return;

    var gesture = nextStopGesture();
    playStopGesture(gesture);
    if (!(await delay(stopGestureDuration(gesture) + 100, token))) return;
    playRow("idle", Infinity);
    var rest = 1600 + Math.floor(Math.random() * 1400);
    if (await delay(rest, token)) runActivityLoop(token);
  }

  function canAnimate() {
    return visible && !isPresentationHidden() && settings.mode !== "off" && !panelOpen && !dragState && !isReducedMotion();
  }

  async function runFixedActivity(token) {
    playRow("idle", Infinity);
    if (!(await delay(2600 + Math.floor(Math.random() * 1800), token)) || !canAnimate() || settings.mode !== "fixed") return;
    if (hasBlockingDialog()) { runActivityLoop(token); return; }
    var name = FIXED_ACTIVITY_ORDER[fixedActivityIndex % FIXED_ACTIVITY_ORDER.length];
    fixedActivityIndex += 1;
    playDeskRow(name, 1);
    var duration = DESK_ROWS[name].durations.reduce(function (sum, value) { return sum + value; }, 0);
    if (await delay(duration + 100, token)) runActivityLoop(token);
  }

  function nextStopGesture() {
    var name = STOP_GESTURE_ORDER[stopGestureIndex % STOP_GESTURE_ORDER.length];
    stopGestureIndex += 1;
    return STOP_GESTURES[name];
  }

  function stopGestureDuration(gesture) {
    return gesture.enter + gesture.hold + gesture.exit;
  }

  function moveTo(target, token) {
    var start = { x: position.x, y: position.y };
    var dx = target.x - start.x;
    var dy = target.y - start.y;
    var distance = Math.sqrt(dx * dx + dy * dy);
    if (distance < 28) return Promise.resolve(true);
    playRow(travelRowFor(dx), Infinity);
    var speed = 118;
    var walkDuration = Math.max(1250, Math.min(5600, distance / speed * 1000));
    var duration = walkDuration + TRAVEL_TURN_DELAY;
    var turnOffset = TRAVEL_TURN_DELAY / duration;
    var next = mover.animate([
      { transform: transformFor(start), offset: 0, easing: "linear" },
      { transform: transformFor(start), offset: turnOffset, easing: "cubic-bezier(.38,.05,.2,1)" },
      { transform: transformFor(target) }
    ], { duration: duration, easing: "linear", fill: "forwards" });
    var previous = movementAnimation;
    movementAnimation = next;
    if (previous) previous.cancel();
    return next.finished.then(function () {
      if (token !== sequenceToken) return false;
      position = target;
      return true;
    }).catch(function () { return false; });
  }

  function travelRowFor(dx) {
    var pet = PETS[settings.character] || PETS.suzuto;
    return dx >= 0 ? pet.travelRows.right : pet.travelRows.left;
  }

  function transformFor(point) {
    return "translate3d(" + Math.round(point.x) + "px," + Math.round(point.y) + "px,0)";
  }

  function freezeMovement() {
    if (!movementAnimation) return;
    var previous = movementAnimation;
    if (!mover || !mover.getClientRects().length) {
      previous.cancel();
      movementAnimation = null;
      return;
    }
    var rect = mover.getBoundingClientRect();
    var current = { x: rect.left, y: rect.top };
    var hold = mover.animate([
      { transform: transformFor(current) },
      { transform: transformFor(current) }
    ], { duration: 1, fill: "forwards" });
    movementAnimation = hold;
    position = current;
    previous.cancel();
  }

  function parkAtSafeCorner() {
    root.classList.remove("has-no-safe-target");
    var size = petSize();
    var viewport = viewportWindow();
    var target = clampToViewport({
      x: Math.max(10, viewport.innerWidth - size.width - 72),
      y: Math.max(54, viewport.innerHeight - size.height - 74)
    }, size, viewport);
    position = target;
    var next = mover.animate([
      { transform: transformFor(target) },
      { transform: transformFor(target) }
    ], { duration: 1, fill: "forwards" });
    var previous = movementAnimation;
    movementAnimation = next;
    if (previous) previous.cancel();
  }

  function petSize() {
    var rect = mover.getBoundingClientRect();
    var viewport = viewportWindow();
    return { width: rect.width || (viewport.innerWidth <= 700 ? 88 : 118), height: rect.height || (viewport.innerWidth <= 700 ? 96 : 128) };
  }

  function clampToViewport(target, size, viewport) {
    var maximumX = Math.max(0, viewport.innerWidth - size.width - 8);
    var maximumY = Math.max(0, viewport.innerHeight - size.height - 8);
    var minimumX = Math.min(8, maximumX);
    var minimumY = Math.min(isFloatingWindowOpen() ? 8 : 46, maximumY);
    var sales = salesMovementBounds(size);
    if (sales) {
      minimumX = sales.left; maximumX = sales.right;
      minimumY = sales.top; maximumY = sales.bottom;
    }
    return {
      x: Math.max(minimumX, Math.min(target.x, maximumX)),
      y: Math.max(minimumY, Math.min(target.y, maximumY))
    };
  }

  function findSafeTarget() {
    var size = petSize();
    var viewport = viewportWindow();
    var width = Math.max(1, viewport.innerWidth - size.width - 18);
    var height = Math.max(1, viewport.innerHeight - size.height - 18);
    var minimumY = isFloatingWindowOpen() ? 8 : (viewport.innerWidth <= 700 ? Math.max(48, height * .42) : 52);
    var rects = collectExclusionRects();
    var horizontalOnly = settings.mode === "horizontal";
    var verticalOnly = settings.mode === "vertical";
    var fixedX = Math.max(10, Math.min(position.x, width - 10));
    var fixedY = Math.max(minimumY, Math.min(position.y, height - 12));
    var sales = salesMovementBounds(size);
    if (salesDock) {
      if (!sales) return null;
      for (var salesAttempt = 0; salesAttempt < 32; salesAttempt += 1) {
        var salesTarget = {
          x: verticalOnly ? Math.max(sales.left, Math.min(position.x, sales.right)) : sales.left + Math.random() * (sales.right - sales.left),
          y: horizontalOnly ? Math.max(sales.top, Math.min(position.y, sales.bottom)) : sales.top + Math.random() * (sales.bottom - sales.top)
        };
        if (isSafeCandidate(salesTarget, size, rects)) return salesTarget;
      }
      return null;
    }
    for (var attempt = 0; attempt < 32; attempt += 1) {
      var x;
      var y;
      x = verticalOnly ? fixedX : 10 + Math.random() * Math.max(1, width - 20);
      y = horizontalOnly ? fixedY : minimumY + Math.random() * Math.max(1, height - minimumY - 12);
      var candidate = { x: x, y: y };
      if (isSafeCandidate(candidate, size, rects)) return candidate;
    }
    var fallbackY = Math.max(minimumY, height - 20);
    var fallbacks = horizontalOnly ? [
      { x: 14, y: fixedY },
      { x: Math.max(14, width - 14), y: fixedY }
    ] : verticalOnly ? [
      { x: fixedX, y: minimumY },
      { x: fixedX, y: fallbackY }
    ] : [
      { x: 14, y: fallbackY },
      { x: Math.max(14, width - 14), y: fallbackY },
      { x: 14, y: minimumY },
      { x: Math.max(14, width - 14), y: minimumY }
    ];
    for (var fallbackIndex = 0; fallbackIndex < fallbacks.length; fallbackIndex += 1) {
      if (isSafeCandidate(fallbacks[fallbackIndex], size, rects)) return fallbacks[fallbackIndex];
    }
    if (isFloatingWindowOpen()) return clampToViewport({ x: 8, y: 8 }, size, viewport);
    return null;
  }

  // Reserve a control-free strip outside the scrolling results; never lift the pet over details.
  function syncSalesDock() {
    var host = document.querySelector("#screen-search .left-col");
    var salesContext = visible && isSystemAdminSession() && !isFloatingWindowOpen() && activeScreenName() === "search" && window.innerWidth >= 768 && !!host;
    root.classList.toggle("is-sales-context", salesContext);
    var enabled = salesContext && settings.mode !== "off";
    var wasDocked = !!(salesDock && salesDock.parentElement);
    if (!enabled || (salesDock && salesDock.parentElement !== host)) {
      if (salesDock) salesDock.remove();
      salesDock = null;
      root.classList.remove("is-sales-docked");
      if (!enabled) return;
      wasDocked = false;
    }
    if (!salesDock) {
      salesDock = document.createElement("div");
      salesDock.className = "dcats-concierge-sales-dock";
      salesDock.setAttribute("aria-hidden", "true");
      host.appendChild(salesDock);
    }
    root.classList.add("is-sales-docked");
    var bounds = salesMovementBounds(petSize());
    if (bounds && (!wasDocked || position.x < bounds.left || position.x > bounds.right || position.y < bounds.top || position.y > bounds.bottom)) {
      // A direct placement is intentional: crossing the right-hand product detail is not a safe walk.
      freezeMovement();
      parkAtSafeCorner();
    }
  }

  function salesMovementBounds(size) {
    if (!salesDock || !salesDock.parentElement || isFloatingWindowOpen() || activeScreenName() !== "search" || window.innerWidth < 768) return null;
    var rect = salesDock.getBoundingClientRect();
    var left = Math.max(8, rect.left + 8), top = Math.max(46, rect.top + 8);
    // Keep the same 18px safety margin used around the adjacent detail panel.
    var right = Math.min(window.innerWidth - size.width - 8, rect.right - size.width - 26);
    var bottom = Math.min(window.innerHeight - size.height - 8, rect.bottom - size.height - 8);
    return right >= left && bottom >= top ? { left: left, top: top, right: right, bottom: bottom } : null;
  }

  function collectExclusionRects() {
    var selectors = "button,input,select,textarea,a[href],summary,[role='button'],[role='link'],[role='dialog'],[tabindex]:not([tabindex='-1']),[data-production-index],.sales-order-detail-head,.sales-order-detail-overview-grid,.shipping-document-required-documents,.shipping-document-delivery,.shipping-pickup-contact,.sales-order-dispatch-summary,.sales-order-waybill-progress,.core-return-mgmt-detail-head,.core-return-mgmt-facts,.core-return-mgmt-section,.core-return-mgmt-history,.form-overlay,.overlay.show,.panel.show,.fullscreen,.toast,.loading-overlay";
    var rects = [];
    if (!isFloatingWindowOpen()) {
      var active = document.querySelector(".screen.active");
      var results = salesDock ? document.querySelector("#screen-search .list-area") : null;
      var resultsRect = results && results.getBoundingClientRect();
      var elements = active ? active.querySelectorAll(selectors) : [];
      for (var i = 0; i < elements.length && rects.length < 260; i += 1) {
        var element = elements[i];
        if (!isElementVisible(element)) continue;
        var rect = element.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 8) continue;
        var exclusion = { left: rect.left - 18, top: rect.top - 18, right: rect.right + 18, bottom: rect.bottom + 18 };
        if (resultsRect && results.contains(element)) {
          exclusion.left = Math.max(exclusion.left, resultsRect.left);
          exclusion.top = Math.max(exclusion.top, resultsRect.top);
          exclusion.right = Math.min(exclusion.right, resultsRect.right);
          exclusion.bottom = Math.min(exclusion.bottom, resultsRect.bottom);
          if (exclusion.right <= exclusion.left || exclusion.bottom <= exclusion.top) continue;
        }
        rects.push(exclusion);
      }
    }
    [launcher, panel].forEach(function (element) {
      if (!element || !isElementVisible(element)) return;
      var rect = element.getBoundingClientRect();
      rects.push({ left: rect.left - 18, top: rect.top - 18, right: rect.right + 18, bottom: rect.bottom + 18 });
    });
    return rects;
  }

  function isSafeCandidate(candidate, size, rects) {
    var left = candidate.x;
    var top = candidate.y;
    var right = left + size.width;
    var bottom = top + size.height;
    for (var i = 0; i < rects.length; i += 1) {
      var rect = rects[i];
      if (left < rect.right && right > rect.left && top < rect.bottom && bottom > rect.top) return false;
    }
    for (var step = 1; step < 12; step += 1) {
      var ratio = step / 12;
      var sample = {
        x: position.x + (candidate.x - position.x) * ratio,
        y: position.y + (candidate.y - position.y) * ratio
      };
      var sampleRight = sample.x + size.width;
      var sampleBottom = sample.y + size.height;
      for (var j = 0; j < rects.length; j += 1) {
        var obstacle = rects[j];
        if (sample.x < obstacle.right && sampleRight > obstacle.left && sample.y < obstacle.bottom && sampleBottom > obstacle.top) return false;
      }
    }
    return true;
  }

  function isElementVisible(element) {
    if (!element || element.hidden) return false;
    var ownerWindow = element.ownerDocument && element.ownerDocument.defaultView;
    var style = (ownerWindow || window).getComputedStyle(element);
    var rect = element.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity || 1) !== 0 && rect.width > 0 && rect.height > 0;
  }

  function hasBlockingDialog() {
    var dialogs = document.querySelectorAll("[role='dialog'],.form-overlay,.overlay.show,.panel.show,.fullscreen,.loading-overlay");
    for (var i = 0; i < dialogs.length; i += 1) {
      if (panel.contains(dialogs[i]) || dialogs[i] === panel) continue;
      if (salesDock && salesMovementBounds(petSize()) && dialogs[i] === document.querySelector("#screen-search .right-col > #panel")) {
        var detailRect = dialogs[i].getBoundingClientRect();
        if (detailRect.left >= salesDock.getBoundingClientRect().right - 1) continue;
      }
      if (isElementVisible(dialogs[i]) && dialogs[i].getBoundingClientRect().width > 20) return true;
    }
    return false;
  }

  function playRow(name, iterations) {
    if (settings.mode === "fixed") return playDeskRow(DESK_STATE_ROWS[name] || "idle", iterations);
    var rowName = ROWS[name] ? name : "idle";
    var row = ROWS[rowName];
    if (!sprite || typeof sprite.animate !== "function") return null;
    if (isReducedMotion()) {
      return showFrame(row.row, 0);
    }
    var visualKey = "row:" + rowName + ":" + String(iterations == null ? 1 : iterations);
    if (currentVisualKey === visualKey && spriteAnimation && spriteAnimation.playState === "running") return spriteAnimation;
    if (spriteAnimation) spriteAnimation.cancel();
    var total = row.durations.reduce(function (sum, duration) { return sum + duration; }, 0);
    var elapsed = 0;
    var frames = [];
    row.durations.forEach(function (duration, column) {
      frames.push({ offset: elapsed / total, backgroundPosition: backgroundPosition(row.row, column, 1), backgroundSize: "800% 1100%", easing: "steps(1, end)" });
      elapsed += duration;
    });
    frames.push({ offset: 1, backgroundPosition: backgroundPosition(row.row, row.durations.length - 1, 1), backgroundSize: "800% 1100%", easing: "steps(1, end)" });
    currentVisualKey = visualKey;
    spriteAnimation = sprite.animate(frames, { duration: total, iterations: iterations == null ? 1 : iterations, fill: "forwards" });
    return spriteAnimation;
  }

  function showFrame(row, column, scale) {
    if (settings.mode === "fixed") return showDeskFrame(0, 0);
    if (!sprite || typeof sprite.animate !== "function") return null;
    var resolvedScale = Number(scale) > 0 ? Number(scale) : 1;
    var visualKey = "frame:" + row + ":" + column + ":" + resolvedScale;
    if (currentVisualKey === visualKey && spriteAnimation) return spriteAnimation;
    if (spriteAnimation) spriteAnimation.cancel();
    var value = backgroundPosition(row, column, resolvedScale);
    var size = (800 * resolvedScale) + "% " + (1100 * resolvedScale) + "%";
    currentVisualKey = visualKey;
    spriteAnimation = sprite.animate([
      { backgroundPosition: value, backgroundSize: size },
      { backgroundPosition: value, backgroundSize: size }
    ], { duration: 1, fill: "forwards" });
    return spriteAnimation;
  }

  function showDeskFrame(row, column) {
    if (!sprite || typeof sprite.animate !== "function") return null;
    var visualKey = "desk-frame:" + row + ":" + column;
    if (currentVisualKey === visualKey && spriteAnimation) return spriteAnimation;
    if (spriteAnimation) spriteAnimation.cancel();
    var frame = { backgroundPosition: (column * 100 / 3) + "% " + (row * 20) + "%", backgroundSize: "400% 600%" };
    currentVisualKey = visualKey;
    spriteAnimation = sprite.animate([frame, frame], { duration: 1, fill: "forwards" });
    return spriteAnimation;
  }

  function playDeskRow(name, iterations) {
    if (!sprite || typeof sprite.animate !== "function") return null;
    if (isReducedMotion()) return showDeskFrame(0, 0);
    var rowName = DESK_ROWS[name] ? name : "idle", row = DESK_ROWS[rowName];
    var visualKey = "desk-row:" + rowName + ":" + String(iterations == null ? 1 : iterations);
    if (currentVisualKey === visualKey && spriteAnimation && spriteAnimation.playState === "running") return spriteAnimation;
    if (spriteAnimation) spriteAnimation.cancel();
    var total = row.durations.reduce(function (sum, value) { return sum + value; }, 0), elapsed = 0, frames = [];
    row.durations.forEach(function (duration, column) {
      frames.push({ offset: elapsed / total, backgroundPosition: (column * 100 / 3) + "% " + (row.row * 20) + "%", backgroundSize: "400% 600%", easing: "steps(1, end)" });
      elapsed += duration;
    });
    frames.push({ offset: 1, backgroundPosition: "100% " + (row.row * 20) + "%", backgroundSize: "400% 600%", easing: "steps(1, end)" });
    currentVisualKey = visualKey;
    spriteAnimation = sprite.animate(frames, { duration: total, iterations: iterations == null ? 1 : iterations, fill: "forwards" });
    return spriteAnimation;
  }

  function playStopGesture(gesture) {
    if (!sprite || typeof sprite.animate !== "function") return null;
    if (!gesture || !Number.isInteger(gesture.column)) return playRow("idle", Infinity);
    if (isReducedMotion()) return showFrame(ROWS.idle.row, 0);
    var total = stopGestureDuration(gesture);
    var targetPosition = backgroundPosition(ROWS.review.row, gesture.column, 1);
    var idlePosition = backgroundPosition(ROWS.idle.row, 0, 1);
    var visualKey = "stop:" + gesture.column;
    if (currentVisualKey === visualKey && spriteAnimation && spriteAnimation.playState === "running") return spriteAnimation;
    if (spriteAnimation) spriteAnimation.cancel();
    var enterOffset = gesture.enter / total;
    var exitOffset = (gesture.enter + gesture.hold) / total;
    var frames = [
      { offset: 0, backgroundPosition: idlePosition, backgroundSize: "800% 1100%", easing: "steps(1, end)" },
      { offset: enterOffset, backgroundPosition: targetPosition, backgroundSize: "800% 1100%", easing: "steps(1, end)" },
      { offset: exitOffset, backgroundPosition: targetPosition, backgroundSize: "800% 1100%", easing: "steps(1, end)" },
      { offset: 1, backgroundPosition: idlePosition, backgroundSize: "800% 1100%", easing: "steps(1, end)" }
    ];
    currentVisualKey = visualKey;
    spriteAnimation = sprite.animate(frames, { duration: total, iterations: 1, fill: "forwards" });
    return spriteAnimation;
  }

  function backgroundPosition(row, column, scale) {
    var resolvedScale = Number(scale) > 0 ? Number(scale) : 1;
    var x = (((1 - resolvedScale) / 2) - column * resolvedScale) / (1 - 8 * resolvedScale) * 100;
    var y = ((1 - resolvedScale) - row * resolvedScale) / (1 - 11 * resolvedScale) * 100;
    return x + "% " + y + "%";
  }

  function gazeScale(index) {
    var scales = GAZE_FRAME_SCALES[settings.character] || GAZE_FRAME_SCALES.suzuto;
    return scales[index] || 1;
  }

  function bindDragSurface(surface) {
    surface.addEventListener("pointermove", onDragPointerMove, { passive: false });
    surface.addEventListener("pointerup", onDragPointerEnd);
    surface.addEventListener("pointercancel", onDragPointerEnd);
    surface.addEventListener("pointermove", onQuestionPointerMove, { passive: false });
    surface.addEventListener("pointerup", onQuestionPointerEnd);
    surface.addEventListener("pointercancel", onQuestionPointerEnd);
    surface.defaultView.addEventListener("blur", function () {
      if (questionDragState && questionDragState.document === surface) endQuestionDrag();
    });
  }

  function onDragPointerDown(event) {
    if (!isSystemAdminSession() || !visible || panelOpen || settings.mode === "off") return;
    if (event.isPrimary === false || Number.isFinite(event.button) && event.button !== 0) return;
    if (event.preventDefault) event.preventDefault();
    if (event.stopPropagation) event.stopPropagation();
    stopActivity();
    root.classList.remove("has-no-safe-target");
    var rect = mover.getBoundingClientRect();
    dragState = {
      pointerId: event.pointerId,
      startX: Number(event.clientX) || 0,
      startY: Number(event.clientY) || 0,
      originX: rect.left,
      originY: rect.top,
      moved: false
    };
    root.classList.add("is-dragging");
    if (hitTarget.setPointerCapture && event.pointerId != null) {
      try { hitTarget.setPointerCapture(event.pointerId); } catch (error) { /* Pointer capture can be unavailable during synthetic events. */ }
    }
    playRow("idle", Infinity);
  }

  function onDragPointerMove(event) {
    if (!dragState || event.pointerId !== dragState.pointerId) return;
    var clientX = Number(event.clientX);
    var clientY = Number(event.clientY);
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    var dx = clientX - dragState.startX;
    var dy = clientY - dragState.startY;
    if (!dragState.moved && Math.sqrt(dx * dx + dy * dy) < 5) return;
    dragState.moved = true;
    if (event.preventDefault) event.preventDefault();
    if (event.stopPropagation) event.stopPropagation();
    var size = petSize();
    var viewport = viewportWindow();
    holdMoverAt(clampToViewport({
      x: dragState.originX + dx,
      y: dragState.originY + dy
    }, size, viewport));
  }

  function onDragPointerEnd(event) {
    if (!dragState || event.pointerId !== dragState.pointerId) return;
    if (Number.isFinite(Number(event.clientX)) && Number.isFinite(Number(event.clientY))) onDragPointerMove(event);
    var moved = dragState.moved;
    clearDragState();
    if (moved) suppressHitTargetClickUntil = Date.now() + 500;
    if (!visible || isPresentationHidden() || settings.mode === "off" || panelOpen) return;
    if (isReducedMotion()) {
      showFrame(ROWS.idle.row, 0);
      return;
    }
    playRow("idle", Infinity);
    if (settings.mode === "fixed") { startActivity(); return; }
    sequenceToken += 1;
    var token = sequenceToken;
    clearActivityTimer();
    activityTimer = setTimeout(function () {
      activityTimer = null;
      if (token === sequenceToken) runActivityLoop(token);
    }, moved ? 900 : 300);
  }

  function clearDragState() {
    if (!dragState) return;
    var pointerId = dragState.pointerId;
    dragState = null;
    root.classList.remove("is-dragging");
    if (hitTarget.releasePointerCapture && pointerId != null) {
      try {
        if (!hitTarget.hasPointerCapture || hitTarget.hasPointerCapture(pointerId)) hitTarget.releasePointerCapture(pointerId);
      } catch (error) { /* The browser may release capture before pointercancel. */ }
    }
  }

  function holdMoverAt(target) {
    position = target;
    var next = mover.animate([
      { transform: transformFor(target) },
      { transform: transformFor(target) }
    ], { duration: 1, fill: "forwards" });
    var previous = movementAnimation;
    movementAnimation = next;
    if (previous) previous.cancel();
  }

  function onPointerMove(event) {
    if (dragState || settings.mode === "fixed") return;
    if (isFloatingWindowOpen() && event.target && event.target.ownerDocument !== floatingWindow.document) return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.at = Date.now();
    if (pointerFrameRequest != null) return;
    pointerFrameRequest = window.requestAnimationFrame(function () {
      pointerFrameRequest = null;
      updatePointerGaze();
    });
  }

  function updatePointerGaze() {
    if (settings.mode === "fixed" || !canAnimate() || movementAnimation && movementAnimation.playState === "running") return;
    var rect = mover.getBoundingClientRect();
    var dx = pointer.x - (rect.left + rect.width / 2);
    var dy = pointer.y - (rect.top + rect.height / 2);
    var deadzone = Math.max(GAZE_MIN_DISTANCE, Math.max(rect.width, rect.height) * GAZE_DISTANCE_RATIO);
    if (Math.sqrt(dx * dx + dy * dy) < deadzone) {
      playRow("idle", Infinity);
      return;
    }
    var degrees = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
    var index = Math.round(degrees / 22.5) % 16;
    showFrame(index < 8 ? 9 : 10, index < 8 ? index : index - 8, gazeScale(index));
  }

  function onAppInteraction(event) {
    if (!visible || settings.mode !== "active" || root.contains(event.target)) return;
    var target = event.target && event.target.closest ? event.target.closest("button,a[href]") : null;
    if (!target) return;
    lastInteractionAt = Date.now();
    if (Math.random() < .22) playExternalState(Math.random() < .55 ? "review" : "success", 1250);
  }

  function onConciergeState(event) {
    var detail = event && event.detail;
    var state = typeof detail === "string" ? detail : detail && detail.state;
    var duration = detail && Number(detail.duration);
    playExternalState(state, Number.isFinite(duration) ? duration : 2200);
  }

  function playExternalState(state, duration) {
    var rowName = {
      working: "running",
      waiting: "waiting",
      review: "review",
      failed: "failed",
      success: "jumping",
      greeting: "waving"
    }[state];
    if (!rowName || !isSystemAdminSession() || !visible || isPresentationHidden() || settings.mode === "off" || dragState || root.classList.contains("has-no-safe-target")) return;
    root.classList.remove("has-no-safe-target");
    sequenceToken += 1;
    clearActivityTimer();
    freezeMovement();
    externalStateUntil = Date.now() + Math.max(700, duration || 2200);
    playRow(rowName, state === "working" || state === "waiting" ? Infinity : 2);
    if (STATE_MESSAGE_KEYS[state]) showBubble(copy(STATE_MESSAGE_KEYS[state]), duration || 2200);
    var token = sequenceToken;
    activityTimer = setTimeout(function () {
      activityTimer = null;
      if (token !== sequenceToken) return;
      externalStateUntil = 0;
      syncRunningState();
    }, Math.max(700, duration || 2200));
  }

  function showBubble(message, duration) {
    if (!bubble || !message) return;
    var moverRect = mover.getBoundingClientRect();
    mover.classList.toggle("has-left-bubble", moverRect.left + moverRect.width / 2 > viewportWindow().innerWidth / 2);
    bubble.textContent = message;
    bubble.classList.add("is-visible");
    if (bubbleTimer) clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(function () {
      bubble.classList.remove("is-visible");
      bubbleTimer = null;
    }, duration || 2200);
  }

  function scheduleViewportSync() {
    if (!root || layoutFrameRequest != null) return;
    root.classList.add("is-revalidating");
    layoutFrameWindow = viewportWindow();
    layoutFrameRequest = layoutFrameWindow.requestAnimationFrame(syncViewportLayout);
  }

  function cancelLayoutFrame() {
    if (layoutFrameRequest != null && layoutFrameWindow && typeof layoutFrameWindow.cancelAnimationFrame === "function") {
      layoutFrameWindow.cancelAnimationFrame(layoutFrameRequest);
    }
    layoutFrameRequest = null;
    layoutFrameWindow = null;
    if (root) root.classList.remove("is-revalidating");
  }

  function syncViewportLayout() {
    layoutFrameRequest = null;
    layoutFrameWindow = null;
    if (!visible) {
      root.classList.remove("is-revalidating");
      return;
    }
    freezeMovement();
    var size = petSize();
    var viewport = viewportWindow();
    position = clampToViewport(position, size, viewport);
    var next = mover.animate([
      { transform: transformFor(position) },
      { transform: transformFor(position) }
    ], { duration: 1, fill: "forwards" });
    var previous = movementAnimation;
    movementAnimation = next;
    if (previous) previous.cancel();
    root.classList.remove("is-revalidating");
    syncRunningState();
  }

  function publicState(state, options) {
    playExternalState(state, options && options.duration);
  }

  function initialize() {
    buildUi();
    parkAtSafeCorner();
    window.DcatsConcierge = Object.freeze({
      setState: publicState,
      setCharacter: selectCharacter,
      setMode: selectMode,
      openSettings: openPanel,
      toggleFloating: toggleFloatingWindow,
      getSettings: function () { return { character: settings.character, mode: settings.mode }; },
      isFloating: isFloatingWindowOpen,
      isIntegrationBusy: function () { return businessPending || bridgeRequestPending || enrollmentPending || reviewPending || backupPending; }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, { once: true });
  else initialize();
})();
