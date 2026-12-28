"""Backstage paths: exports Blender's curves in glTF files, for pathFromGLB().

A glTF file has no curves: they are exported as empty objects, or as loose edges.
This adds the points and handles of each one to its object, on every export.

Install it with Edit > Preferences > Add-ons > Install from Disk.
Guide: https://backstage.unseen.co/docs/guide/manual/camera-paths#from-blender

MIT-0: use it as you like.
"""

import json

bl_info = {
    "name": "Backstage paths",
    "author": "Unseen Studio",
    "version": (1, 0, 0),
    "blender": (3, 6, 0),
    "location": "File > Export > glTF 2.0",
    "description": "Exports the points and handles of curves in glTF files",
    "category": "Import-Export",
}

PROPERTY = "backstage_path"


def round_all(vector):
    return [round(value, 6) for value in vector]


def read_curve(curve):
    """The first spline of a curve that has at least two points."""
    for spline in curve.splines:
        if spline.type == "BEZIER":
            points = [
                [
                    round_all(point.co),
                    round_all(point.handle_left),
                    round_all(point.handle_right),
                ]
                for point in spline.bezier_points
            ]
        else:
            points = [[round_all(point.co[:3])] for point in spline.points]
        if len(points) > 1:
            return {"closed": spline.use_cyclic_u, "points": points}
    return None


class glTF2ExportUserExtension:
    """Blender's glTF exporter finds this by its name."""

    def gather_node_hook(self, gltf2_object, blender_object, export_settings):
        if blender_object is None or blender_object.type != "CURVE":
            return
        path = read_curve(blender_object.data)
        if path is None:
            return
        extras = dict(gltf2_object.extras or {})
        extras[PROPERTY] = json.dumps(path, separators=(",", ":"))
        gltf2_object.extras = extras


def register():
    pass


def unregister():
    pass
