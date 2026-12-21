#!/usr/bin/env bash
# Start Blender (virtual display) with the MCP for Blender addon listening on localhost:9876.
pgrep -x blender >/dev/null && { echo "Blender already running"; exit 0; }
nohup xvfb-run -a -s "-screen 0 1280x720x24" blender > /tmp/blender_mcp_gui.log 2>&1 &
for i in $(seq 1 30); do sleep 1; (exec 3<>/dev/tcp/127.0.0.1/9876) 2>/dev/null && { echo "Blender MCP ready on :9876"; exit 0; }; done
echo "Blender MCP did not start; see /tmp/blender_mcp_gui.log"; exit 1
