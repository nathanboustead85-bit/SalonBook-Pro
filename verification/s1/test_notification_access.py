import unittest
import notification_access as a


class Access(unittest.TestCase):
    def setUp(self):
        self.policy = dict(etag='a',bindings=[dict(role='roles/owner',members=['user:me@example.org'])])
        self.rows = []
        self.parent = None

    def read(self,*args):
        if args[0]=='auth':
            return [dict(account='me@example.org')]
        if args[0]=='services':
            return [dict(config=dict(name=s+'.googleapis.com')) for s in
                    ('pubsub','iam','cloudresourcemanager')]
        if args[0]=='pubsub':
            self.assertEqual(args[2],'list')
            return self.rows
        if args[0]=='iam':
            return dict(name=args[-1],includedPermissions=list(a.NEED | a.WATCH))
        if args[1]=='describe':
            return dict(projectId=a.P,projectNumber=a.N,lifecycleState='ACTIVE',parent=self.parent)
        self.assertEqual(args,('projects','get-iam-policy',a.P))
        return self.policy

    def test_redaction_and_conditional_access(self):
        self.assertIn('missing 0',a.inspect(self.read)[1])
        self.policy['bindings'][0].update(condition={},members=['user:me@example.org','group:other@example.org'])
        result = a.inspect(self.read)
        self.assertIn('missing '+str(len(a.NEED)),result[1])
        self.assertIn('other members 1',result[3])
        self.assertNotIn('@',str(result))

    def test_stop(self):
        self.rows = [dict(name='projects/'+a.P+'/subscriptions/'+a.T+'-pull')]
        with self.assertRaises(ValueError):
            a.inspect(self.read)
        self.rows = []
        self.parent = dict(type='folder')
        with self.assertRaises(ValueError):
            a.inspect(self.read)

    def test_binding_review(self):
        self.rows = None  # no topic or subscription lists in this mode
        self.policy['bindings'].append(dict(role='roles/firebaserules.system',
            members=['serviceAccount:firebase-rules@system.gserviceaccount.com',
                     'user:private@example.org'], condition={'expression':'private'}))
        result = '\n'.join(a.inspect(self.read,bindings_only=True))
        for flag in ('active user unconditional','Rules system pattern conditional',
                     'unclassified conditional','topics.publish','subscriptions.setIamPolicy','HOLD'):
            self.assertIn(flag,result)
        for secret in ('@','private','names unused'):
            self.assertNotIn(secret,result)

    def test_changed_policy(self):
        def drift(*args):
            result = self.read(*args)
            if args[0]=='iam':
                self.policy = dict(self.policy,etag='changed')
            return result
        with self.assertRaises(ValueError):
            a.inspect(drift,bindings_only=True)
