"""Workflows incremental charges only. Never contacts a service."""
from decimal import Decimal
import unittest
from s1_cost_scenarios import workflow_steps


class WorkflowCost(unittest.TestCase):
    def test_unverified_allowance_and_rounding(self):
        self.assertEqual(workflow_steps(1,0)['illustrativePence'],2)
        self.assertEqual(workflow_steps(1000,0)['usd'],Decimal('0.01'))
        self.assertEqual(workflow_steps(1001,0)['usd'],Decimal('0.02'))

    def test_external_callback_is_separate(self):
        self.assertEqual(workflow_steps(1000,1)['illustrativePence'],5)
        self.assertEqual(workflow_steps(5000,2000)['illustrativePence'],12)

    def test_shared_allowance_must_be_explicit(self):
        self.assertEqual(workflow_steps(5000,2000,internal_left=5000,external_left=2000)['usd'],0)
        self.assertEqual(workflow_steps(101,1,internal_left=100,external_left=1)['usd'],Decimal('0.01'))

    def test_invalid_bounds(self):
        for count in (None,True,-1,1.5):
            with self.assertRaises(ValueError):
                workflow_steps(count,0)
        with self.assertRaises(ValueError):
            workflow_steps(10,0,internal_left=5001)
        with self.assertRaises(ValueError):
            workflow_steps(10,0,external_left=2001)
