@tool
extends EditorScript
## Builds a SpriteFrames resource from an Aseprite sprite-sheet JSON (array or hash format, with frame tags).
## Written for Godot 4.x. Open this script in the script editor and use File > Run (Ctrl+Shift+X).
## Set the two paths below first.

const JSON_PATH := "res://sprites/hero.json"
const OUT_PATH := "res://sprites/hero.tres"


func _run() -> void:
	var file := FileAccess.open(JSON_PATH, FileAccess.READ)
	if file == null:
		push_error("Cannot open " + JSON_PATH)
		return
	var data = JSON.parse_string(file.get_as_text())
	if typeof(data) != TYPE_DICTIONARY or not data.has("frames") or not data.has("meta"):
		push_error("Not an Aseprite sprite sheet JSON: " + JSON_PATH)
		return

	var png_path: String = JSON_PATH.get_base_dir().path_join(String(data["meta"]["image"]).get_file())
	var sheet := load(png_path) as Texture2D
	if sheet == null:
		push_error("Cannot load sheet image " + png_path)
		return

	# "frames" is a list (array format) or a dictionary (hash format, insertion order = frame order)
	var frames: Array = data["frames"] if data["frames"] is Array else data["frames"].values()
	var tags: Array = data["meta"].get("frameTags", [])
	if tags.is_empty():
		tags = [{"name": "default", "from": 0, "to": frames.size() - 1}]

	var sf := SpriteFrames.new()
	if sf.has_animation("default"):
		sf.remove_animation("default")

	for tag in tags:
		var anim := String(tag["name"])
		sf.add_animation(anim)
		sf.set_animation_loop(anim, true)
		var unit := INF
		for i in range(int(tag["from"]), int(tag["to"]) + 1):
			unit = minf(unit, float(frames[i].get("duration", 100)))
		sf.set_animation_speed(anim, 1000.0 / unit)
		for i in range(int(tag["from"]), int(tag["to"]) + 1):
			var f: Dictionary = frames[i]
			var r: Dictionary = f["frame"]
			var atlas := AtlasTexture.new()
			atlas.atlas = sheet
			atlas.region = Rect2(r["x"], r["y"], r["w"], r["h"])
			sf.add_frame(anim, atlas, float(f.get("duration", 100)) / unit)

	var err := ResourceSaver.save(sf, OUT_PATH)
	if err == OK:
		print("Saved ", OUT_PATH, " with ", tags.size(), " animation(s)")
	else:
		push_error("Could not save " + OUT_PATH + " (error " + str(err) + ")")
