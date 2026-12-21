"""Compare the simulated stop helpers' local clocks with the original G7 trigger.
Read-only diagnostic, no controls, credentials or cloud requests.
"""
from pathlib import Path
import sys
import subprocess

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'verification'/'s1'))
import test_controls
import test_supervisor


def build():
    case=test_supervisor.Supervisor()
    case.setUp()
    case.now=5  # t=0 trigger, noticed on next poll
    case.lost_reads=25
    with case.assertRaises(TimeoutError):
        case.stop()
    case.assertEqual((case.posts,case.now),(1,30))
    case.sleep(1)
    case.assertEqual(case.request('GET','',timeout=2,allow_redirects=False).json()['status'],'CANCELLED')
    return 'timed out at 30, independent readback at',case.now


def worker():
    case=test_controls.Controls()
    case.setUp()
    try:
        case.now+=5000
        response=case.request
        def delayed(method,url,**kw):
            if url.endswith(case.w.execution) and not case.live:
                case.live=case.now-test_controls.NOW<31000
                result=response(method,url,**kw)
                case.live=False
                return result
            return response(method,url,**kw)
        case.request=delayed
        with case.assertRaises(ValueError):
            case.w.stop(trigger_ms=test_controls.NOW)
        case.assertFalse(case.w.confirmed)
        case.assertEqual(case.now-test_controls.NOW,30000)
        case.sleep(1)
        case.assertTrue(case.w.status()['completionTime'])
        return 'timed out at 30, independent readback at',(case.now-test_controls.NOW)//1000
    finally:
        case.doCleanups()


if __name__=='__main__':
    for kind,simulate in [('build',build),('worker',worker)]:
        state,elapsed=simulate()
        print(kind,state,elapsed,'seconds after trigger',flush=True)
        subprocess.run(['node','-e',"""
        const {reviewStopDeadline}=require('./security/phase78-evidence.cjs');
        const [kind,seconds]=process.argv.slice(1);
        const at=t=>new Date(Date.UTC(2026,11,21,0,0,Number(t))).toISOString();
        const result=reviewStopDeadline({
          environment:'staging',projectId:'boustio-staging',syntheticOnly:true,
          reference:'synthetic-clock',reviewer:'simulated-review',runId:'example',
          stopRequestedAt:at(0),observedAt:at(seconds),workersAtStop:[kind],
          activeWorkers:0,inFlightRequests:0,
          exits:[{runId:'example',workerId:kind,state:'stopped',stoppedAt:at(seconds)}]
        },30000);
        console.log(result);
        require('node:assert/strict').deepEqual(result.failures,['late-confirmation']);
        """,kind,str(elapsed)],cwd=Path(__file__).resolve().parents[1],check=True)
