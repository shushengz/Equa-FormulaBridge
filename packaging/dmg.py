import os
root = defines["root"]
format = "UDZO"
filesystem = "HFS+"
files = [os.path.join(root, "Equa.app")]
symlinks = {"Applications": "/Applications"}
icon_locations = {"Equa.app": (162, 207), "Applications": (478, 207)}
window_rect = ((200, 160), (640, 388))
icon_size = 116
text_size = 14
background = os.path.join(root, "Install.png")
icon = os.path.join(root, "Equa.app", "Contents", "Resources", "AppIcon.icns")
