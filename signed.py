# python3 -I signed.py SIGNED.shortcut < form-source.js: opens a signed shortcut and fails unless it carries exactly this form.
import os, plistlib, struct, subprocess, sys, tempfile
data = open(sys.argv[1], 'rb').read()
size = struct.unpack('<I', data[8:12])[0]
cert = plistlib.loads(data[12:12 + size])['SigningCertificateChain'][0]
with tempfile.TemporaryDirectory() as d:
    key = subprocess.run(['openssl', 'x509', '-inform', 'DER', '-pubkey', '-noout'], input=cert, capture_output=True, check=True).stdout
    open(d + '/key.pem', 'wb').write(key)
    subprocess.run(['aea', 'decrypt', '-i', sys.argv[1], '-o', d + '/a.aar', '-sign-pub', d + '/key.pem'], check=True)
    os.mkdir(d + '/x')
    subprocess.run(['aa', 'extract', '-i', d + '/a.aar', '-d', d + '/x'], check=True)
    flow = plistlib.load(open(d + '/x/Shortcut.wflow', 'rb'))
def texts(v):
    if isinstance(v, str): yield v
    elif isinstance(v, dict):
        for x in v.values(): yield from texts(x)
    elif isinstance(v, list):
        for x in v: yield from texts(x)
question = flow['WFWorkflowImportQuestions'][0]
if flow['WFWorkflowActions'][question['ActionIndex']]['WFWorkflowActionIdentifier'] != 'is.workflow.actions.gettext': sys.exit('the username question points at the wrong step: ' + sys.argv[1])
if flow['WFWorkflowNoInputBehavior']['Name'] != 'WFWorkflowNoInputBehaviorShowError': sys.exit('no message for a run without a web page: ' + sys.argv[1])
source = sys.stdin.read().strip()
if not any(source in t for t in texts(flow)): sys.exit('the signed shortcut does not carry this form: ' + sys.argv[1])
