"""Articulaciones de la clienta generada con IA (ruta B), medidas en las siluetas de la malla de TRELLIS.

Coordenadas del modelo normalizado (alto = 1): x = izquierda de la persona (+), y = atras (+, el frente mira a -y),
z = fraccion del alto desde el suelo. Cada hueso: (cabeza, cola, padre). Los nombres son los de Mixamo (sin el prefijo
`mixamorig:`), un esqueleto reducido de 22 huesos: sin dedos, sin cara y sin giro de columna extra.
"""

PREFIX = "mixamorig:"


def _side(side, sx):
    return {
        f"{side}Shoulder": ((0.0, -0.010, 0.785), (sx * 0.075, -0.008, 0.778), "Spine2"),
        f"{side}Arm":      ((sx * 0.088, -0.005, 0.770), (sx * 0.106, 0.000, 0.620), f"{side}Shoulder"),
        f"{side}ForeArm":  ((sx * 0.106, 0.000, 0.620), (sx * 0.128, 0.000, 0.470), f"{side}Arm"),
        f"{side}Hand":     ((sx * 0.128, 0.000, 0.470), (sx * 0.133, 0.000, 0.420), f"{side}ForeArm"),
        f"{side}UpLeg":    ((sx * 0.054, -0.015, 0.485), (sx * 0.052, -0.030, 0.260), "Hips"),
        f"{side}Leg":      ((sx * 0.052, -0.030, 0.260), (sx * 0.049, 0.010, 0.085), f"{side}UpLeg"),
        f"{side}Foot":     ((sx * 0.049, 0.010, 0.085), (sx * 0.049, -0.060, 0.025), f"{side}Leg"),
        f"{side}ToeBase":  ((sx * 0.049, -0.060, 0.025), (sx * 0.049, -0.105, 0.018), f"{side}Foot"),
    }


BONES = {
    "Hips":   ((0.0, -0.010, 0.485), (0.0, -0.010, 0.560), None),
    "Spine":  ((0.0, -0.010, 0.560), (0.0, -0.010, 0.640), "Hips"),
    "Spine1": ((0.0, -0.010, 0.640), (0.0, -0.010, 0.720), "Spine"),
    "Spine2": ((0.0, -0.010, 0.720), (0.0, -0.010, 0.790), "Spine1"),
    "Neck":   ((0.0, -0.008, 0.790), (0.0, -0.005, 0.855), "Spine2"),
    "Head":   ((0.0, -0.005, 0.855), (0.0, 0.000, 1.000), "Neck"),
}
BONES.update(_side("Left", +1))
BONES.update(_side("Right", -1))
