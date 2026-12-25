"""Tests lab/speed/compare.py with made-up measurements: python3 lab/speed/compare_test.py. Takes 3 seconds and no machine."""
import itertools, math, random, unittest
import compare

WAYS, WHAT = ("direct", "heart", "TCP"), ("Mbit/s out", "Mbit/s in", "ping under load, ms", "processor s per GB")

def table(rng, rounds=14, noise=0.01, change={}):
    """Measurements where one second in fifty was disturbed, so that everything in it is far off."""
    def one(key, new):
        far = math.exp(rng.gauss(0, noise)) * (1 + rng.random() if rng.random() < 0.02 else 1)
        return 100 * far * (change.get(key, 1) if new else 1)
    return {key: [(one(key, False), one(key, True)) for _ in range(rounds)] for key in itertools.product(WAYS, WHAT)}

class Compare(unittest.TestCase):
    def test_ranks_by_hand(self):
        self.assertEqual(compare.ranks([0.3, -0.1, 0.2, -0.2, 0.0]), [5.0, -2.0, 3.5, -3.5, 0.0])

    def test_limit_of_one_line_is_the_one_in_the_books(self):
        # Wilcoxon's table, both sides together: with 12 rounds and 1 in 100, the smaller sum of ranks has to be 7 or less.
        limit = compare.critical([[float(i) for i in range(1, 13)]])
        self.assertEqual([78 - 2 * smaller > limit for smaller in (7, 8)], [True, False])

    def test_two_that_are_the_same(self):
        rng = random.Random(20)
        wrong = sum(compare.report(table(rng, rounds=12))[0][-1] != "No difference that can be seen." for _ in range(60))
        self.assertLessEqual(wrong, 2)

    def test_worse_and_better(self):
        lines, worse = compare.report(table(random.Random(1), change={("heart", "processor s per GB"): 1.05}))
        self.assertTrue(worse)
        self.assertEqual([l.split(",")[0] for l in lines if l.startswith(("WORSE", "BETTER"))], ["WORSE: heart"])
        lines, worse = compare.report(table(random.Random(1), change={("TCP", "Mbit/s in"): 1.05}))
        self.assertFalse(worse)
        self.assertEqual([l.split(",")[0] for l in lines if l.startswith(("WORSE", "BETTER"))], ["BETTER: TCP"])

    def test_range_leaves_out_0_when_the_ranks_say_so(self):
        rng = random.Random(3)
        for _ in range(20):
            rows = [[rng.gauss(0.005, 0.01) for _ in range(12)] for _ in range(3)]
            ranks = [compare.ranks(r) for r in rows]
            limit = compare.critical(ranks)
            for row, r in zip(rows, ranks):
                _, least, most = compare.judge(row, limit)
                self.assertEqual(least > 0 or most < 0, abs(sum(r)) > limit)

    def test_too_few_rounds(self):
        with self.assertRaises(ValueError):
            compare.report(table(random.Random(4), rounds=8))

if __name__ == "__main__":
    unittest.main()
