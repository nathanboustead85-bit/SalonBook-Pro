import unittest
from unittest.mock import Mock
import g1_deny_inventory as inventory


class DenyInventory(unittest.TestCase):
    def read(self, body, status=200, mime='application/json; charset=UTF-8'):
        response = Mock(status_code=status, headers={'Content-Type': mime})
        response.json.return_value = body
        get = Mock(return_value=response)
        result = inventory.count(get)
        get.assert_called_once_with(
            'https://iam.googleapis.com/v2/policies/cloudresourcemanager.googleapis.com%2Fprojects%2F1035453677284/denypolicies',
            allow_redirects=False, timeout=30)
        return result

    def test_empty_proto_and_explicit_array(self):
        self.assertEqual(self.read({}), (0, 'empty IAM response object'))
        self.assertEqual(self.read({'policies': []}), (0, 'explicit list'))

    def test_redaction(self):
        rows = [{'name': inventory.PARENT + '/' + key} for key in ('private-one', 'private-two')]
        self.assertEqual(self.read({'policies': rows}), (2, 'explicit list'))
        with self.assertRaises(SystemExit):
            self.read({'policies': rows * 2})

    def test_incomplete(self):
        for body in (None, [], {'error': {}}, {'policies': None}, {'nextPageToken': 'more'},
                     {'policies': [{}]}, {'policies': [{'name': 'unrelated'}]}):
            with self.subTest(body=body), self.assertRaises(SystemExit):
                self.read(body)

    def test_http_errors(self):
        for status in (204, 302, 403, 404, 500):
            with self.assertRaises(SystemExit):
                self.read({}, status)
        with self.assertRaises(SystemExit):
            self.read({}, mime='text/html')
