#!/usr/bin/env python3
"""냥키용 Firebase 프로젝트를 만든다. Google Cloud Shell에서 한 번 실행하면 된다.

하는 일: 프로젝트 만들기 → 웹 앱 → 이메일/Google 로그인 → 기록 저장소와 규칙 → AI Logic
결제 계정은 연결하지 않는다. 여러 번 실행해도 이미 끝난 단계는 건너뛴다.
"""
import hashlib, json, os, secrets, subprocess, sys, time, urllib.error, urllib.request
from pathlib import Path

DOMAIN = 'lanaseanlee.github.io'
REGION = 'asia-northeast3'  # 서울
FB = os.environ.get('NY_FB', 'https://firebase.googleapis.com')
IDT = os.environ.get('NY_IDT', 'https://identitytoolkit.googleapis.com')
RULE = os.environ.get('NY_RULE', 'https://firebaserules.googleapis.com')
RULES_URL = os.environ.get('NY_RULES_URL', 'https://raw.githubusercontent.com/lanaseanlee/nyangki/main/firestore.rules')
AI = os.environ.get('NY_AI', 'https://firebasevertexai.googleapis.com')
MODEL = 'gemini-3.5-flash-lite'
AC = os.environ.get('NY_AC', 'https://firebaseappcheck.googleapis.com')
RC = os.environ.get('NY_RC', 'https://recaptchaenterprise.googleapis.com')
WAIT = float(os.environ.get('NY_WAIT', '3'))
failed = []


def gcloud(*a, ok=False):
    r = subprocess.run(['gcloud', *a, '--quiet'], capture_output=True, text=True)
    if r.returncode and not ok:
        raise RuntimeError(r.stderr.strip()[-600:])
    return r.stdout.strip() if not r.returncode else ''


class Api(RuntimeError):
    def __init__(self, code, text):
        super().__init__(f'{code} {text}')
        self.code = code


def call(method, url, body=None):
    q = urllib.request.Request(url, method=method, data=None if body is None else json.dumps(body).encode(), headers={
        'Authorization': 'Bearer ' + gcloud('auth', 'print-access-token'), 'Content-Type': 'application/json', 'x-goog-user-project': PID})
    try:
        with urllib.request.urlopen(q, timeout=90) as r:
            return json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        t = e.read().decode('utf8', 'replace')
        try:
            t = json.loads(t)['error']['message']
        except Exception:
            pass
        raise Api(e.code, t[:500])


def wait(op):
    for _ in range(80):
        if op.get('done'):
            if 'error' in op:
                raise RuntimeError(op['error'].get('message', '알 수 없는 오류'))
            return op.get('response', {})
        time.sleep(WAIT)
        op = call('GET', f"{FB}/v1beta1/{op['name']}")
    raise RuntimeError('시간이 너무 오래 걸려요')


def retry(f, n=6):  # 새 프로젝트는 권한과 API가 퍼지는 데 잠깐 걸린다
    for i in range(n):
        try:
            return f()
        except Api as e:
            if e.code not in (403, 404, 429, 500, 503) or i == n - 1:
                raise
            time.sleep(WAIT * 3)


def step(name, f, must=False):
    print(f'· {name} ...', flush=True)
    try:
        r = f()
        print('  됐어요', flush=True)
        return r
    except Exception as e:
        print(f'  안됐어요: {e}', flush=True)
        if must:
            sys.exit('\n여기서 멈췄어요. 위 내용을 그대로 복사해 Claude에게 보내 주세요.')
        failed.append(name)


def project():
    old = [p for p in gcloud('projects', 'list', '--filter=projectId:nyangki-* AND lifecycleState:ACTIVE', '--format=value(projectId)').split() if p.startswith('nyangki-')]
    if old:
        print(f'  이미 있는 {old[0]}을 이어서 써요')
        return old[0]
    pid = 'nyangki-' + secrets.token_hex(3)
    gcloud('projects', 'create', pid, '--name=nyangki')
    return pid


def firebase():
    try:
        call('GET', f'{FB}/v1beta1/projects/{PID}')
        return
    except Api as e:
        if e.code not in (403, 404):
            raise
    try:
        wait(retry(lambda: call('POST', f'{FB}/v1beta1/projects/{PID}:addFirebase', {})))
    except Api as e:
        if e.code == 409:
            return
        if e.code == 403:
            raise RuntimeError(f'{e}\n  Firebase를 처음 쓰면 약관 동의가 먼저 필요해요. https://console.firebase.google.com 에서 "프로젝트 만들기"를 눌러 '
                               f'약관에 동의한 뒤(프로젝트는 만들지 않아도 돼요) 같은 명령을 다시 실행해 주세요.')
        raise


def webapp():
    def f():
        l = call('GET', f'{FB}/v1beta1/projects/{PID}/webApps').get('apps', [])
        return l[0] if l else wait(call('POST', f'{FB}/v1beta1/projects/{PID}/webApps', {'displayName': 'nyangki'}))
    a = retry(f)
    return a['appId'], retry(lambda: call('GET', f"{FB}/v1beta1/projects/{PID}/webApps/{a['appId']}/config"))


def provision(**kw):
    wait(retry(lambda: call('POST', f'{FB}/v1alpha/firebase:provisionFirebaseApp', {'appNamespace': APP, 'parent': f'projects/{PID}', 'webInput': {}, **kw})))


def domains():
    u = f'{IDT}/admin/v2/projects/{PID}/config'
    have = retry(lambda: call('GET', u)).get('authorizedDomains', [])
    if DOMAIN not in have:
        call('PATCH', u + '?updateMask=authorizedDomains', {'authorizedDomains': have + [DOMAIN]})


def database():
    if not gcloud('firestore', 'databases', 'describe', '--database=(default)', f'--project={PID}', ok=True):
        gcloud('firestore', 'databases', 'create', '--database=(default)', f'--location={REGION}', '--type=firestore-native', f'--project={PID}')


def rules():
    with urllib.request.urlopen(RULES_URL, timeout=30) as r:
        src = r.read().decode()
    rs = retry(lambda: call('POST', f'{RULE}/v1/projects/{PID}/rulesets', {'source': {'files': [{'name': 'firestore.rules', 'content': src}]}}))['name']
    rel = {'name': f'projects/{PID}/releases/cloud.firestore', 'rulesetName': rs}
    try:
        call('PATCH', f"{RULE}/v1/{rel['name']}", {'release': rel})
    except Api as e:
        if e.code != 404:
            raise
        call('POST', f'{RULE}/v1/projects/{PID}/releases', rel)


def ask():  # 앱과 똑같은 방법으로 AI를 불러 본다. 되면 '', 아니면 이유
    q = urllib.request.Request(f'{AI}/v1beta/projects/{PID}/models/{MODEL}:generateContent', method='POST', data=json.dumps({
        'contents': [{'role': 'user', 'parts': [{'text': '한 단어로 인사해'}]}]}).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': CFG['apiKey']})
    try:
        with urllib.request.urlopen(q, timeout=90) as r:
            r.read()
            return ''
    except urllib.error.HTTPError as e:
        t = e.read().decode('utf8', 'replace')
        return '' if 'App Check' in t else f'{e.code} {t[:400]}'  # 앱 확인에서 막힌 것은 AI가 켜졌다는 뜻이다
    except OSError as e:
        return f'대답이 늦어요: {e}'


def works(n=5):
    for _ in range(n):
        why = ask()
        if not why:
            return ''
        time.sleep(WAIT * 3)
    return why


def ailogic():
    if not ask():
        return
    gcloud('services', 'enable', 'firebasevertexai.googleapis.com', 'generativelanguage.googleapis.com', f'--project={PID}')
    u = f'{AI}/v1beta/projects/{PID}/locations/global/config?updateMask=generativeLanguageConfig'
    tried = []

    def with_key():  # 예전 방식: Gemini 전용으로 제한한 키를 구글 서버에만 등록한다(앱에는 넣지 않는다)
        gcloud('services', 'enable', 'apikeys.googleapis.com', f'--project={PID}')
        k = gcloud('services', 'api-keys', 'create', '--display-name=nyangki-ai-logic', '--api-target=service=generativelanguage.googleapis.com', f'--project={PID}', '--format=value(response.keyString)')
        call('PATCH', u, {'generativeLanguageConfig': {'apiKey': k}})
    for f in (lambda: provision(firebaseAiLogicInput={}), lambda: call('PATCH', u, {'generativeLanguageConfig': {}}), with_key):
        try:
            f()
        except Exception as e:
            tried.append(str(e)[:300])
        why = works()
        if not why:
            return
    raise RuntimeError(why + '\n  ' + '\n  '.join(tried))


def appcheck():  # 이 앱 주소에서 온 요청만 AI를 쓰게 한다. 남이 무료 한도를 쓰지 못하게 막는 장치
    gcloud('services', 'enable', 'firebaseappcheck.googleapis.com', 'recaptchaenterprise.googleapis.com', f'--project={PID}')
    ks = retry(lambda: call('GET', f'{RC}/v1/projects/{PID}/keys')).get('keys', [])
    k = next((k for k in ks if k.get('displayName') == 'nyangki-web'), None) or call('POST', f'{RC}/v1/projects/{PID}/keys', {
        'displayName': 'nyangki-web', 'webSettings': {'allowedDomains': [DOMAIN], 'integrationType': 'SCORE'}})
    site = k['name'].split('/')[-1]
    u = f'{AC}/v1/projects/{PID}/apps/{APP}/recaptchaEnterpriseConfig?updateMask='
    try:  # 무료 요금제의 점수는 0.1, 0.3, 0.7, 0.9뿐이라 0.1(봇이 거의 확실함)만 막는다
        retry(lambda: call('PATCH', u + 'siteKey,riskAnalysis', {'siteKey': site, 'riskAnalysis': {'minValidScore': 0.3}}))
    except Api:
        retry(lambda: call('PATCH', u + 'siteKey', {'siteKey': site}))
    return site


if __name__ == '__main__':
    MAIL = gcloud('config', 'get-value', 'account', ok=True)
    if not MAIL or MAIL == '(unset)':
        sys.exit('구글 계정에 로그인된 Cloud Shell에서 실행해 주세요.')
    print(f'{MAIL} 계정에 냥키용 프로젝트를 만들어요. 결제는 연결하지 않아요.')
    print('이 이메일은 Google 로그인 화면에 앱 문의처로 보일 수 있어요.\n')
    PID = step('프로젝트', project, True)
    step('필요한 기능 켜기', lambda: gcloud('services', 'enable', 'firebase.googleapis.com', 'identitytoolkit.googleapis.com', 'firestore.googleapis.com', 'firebaserules.googleapis.com', f'--project={PID}'), True)
    step('Firebase 연결', firebase, True)
    APP, CFG = step('웹 앱', webapp, True)
    step('이메일 로그인', lambda: provision(firebaseAuthInput={'emailAuthProviderMode': 'PROVIDER_ENABLED'}))
    step('Google 로그인', lambda: provision(firebaseAuthInput={'googleSigninProviderMode': 'PROVIDER_ENABLED', 'googleSigninProviderConfig': {
        'publicDisplayName': 'Nyangki', 'customerSupportEmail': MAIL, 'oauthRedirectUris': [f'https://{PID}.firebaseapp.com/__/auth/handler']}}))
    step('로그인 주소 등록', domains)
    step('기록 저장소', database)
    step('본인 기록만 보는 규칙', rules)
    step('AI 켜고 확인하기', ailogic)
    SITE = step('앱 확인(App Check)', appcheck)
    keep = ('apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId')
    print('\n━━━━ 여기부터 복사해서 Claude에게 보내 주세요 ━━━━')
    print(json.dumps({k: CFG[k] for k in keep if CFG.get(k)}, indent=1))
    if SITE:
        print('사이트 키:', SITE)
        print('확인 번호:', hashlib.sha256(SITE.encode()).hexdigest()[:8])
    print('안된 단계:', ', '.join(failed) or '없음')
    print('━━━━ 여기까지 ━━━━')
