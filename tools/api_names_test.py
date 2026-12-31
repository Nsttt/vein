"""Fields can span several tables, but must stay with their response."""
import unittest

from api_names import missing


class Responses(unittest.TestCase):
    def test_network_fields(self):
        types = {"NetworkView": [("status", "str"), ("refusedRoutes", "Vec<RefusedRouteView>")],
                 "RefusedRouteView": [("reason", "str")]}
        index = "| GET `/network` | See joined networks |\n"
        network = """### GET /network

| Field | Type |
|---|---|
| `status` | string |

#### Routes

| Field | Type |
|---|---|
| `refusedRoutes` | array |
| `reason` | string |
"""
        other = "### GET /peer\n\n`status` and `reason`\n"
        for field, owner in [("status", "NetworkView"), ("reason", "RefusedRouteView")]:
            with self.subTest(field=field):
                changed = network.replace(f"`{field}`", "omitted")
                self.assertEqual(missing(index + changed + other, types, ["NetworkView"]), [f"{owner}: {field}"])
        self.assertEqual(missing(index + network + other, types, ["NetworkView"]), [])


if __name__ == "__main__":
    unittest.main()
