from flask import Blueprint, request, jsonify
from controllers.fetch_bridge import fetch_next_options, fetch_bridge

main_route_bp = Blueprint("main_routes", __name__)

# ---------------------------------
# HEALTH CHECK
# ---------------------------------
@main_route_bp.route("/", methods=["GET"])
def health_check():
    return jsonify({
        "status": "success",
        "message": "Railway Chatbot Backend is running"
    })


# ---------------------------------
# GET NEXT OPTIONS
# ---------------------------------
@main_route_bp.route("/get-options", methods=["POST"])
def get_next_options():
    try:
        data = request.get_json() or {}

        # Always ensure selection_path exists
        selected_option = data.get("selected_option")
        selection_path = data.get("selection_path")

        # Call service to fetch next options
        next_options = fetch_next_options({
            "selected_option": selected_option,
            "selection_path": selection_path
        })

        return jsonify({"next_options": next_options})

    except Exception as e:
        print(f"Error in /get-options: {str(e)}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e), "next_options": []}), 500


# ---------------------------------
# GET FINAL TABLE DATA
# ---------------------------------
@main_route_bp.route("/get-response", methods=["POST"])
def get_final_response():
    try:
        data = request.get_json() or {}
        selection_path = data.get("selection_path", {})

        # Return final bridge data based on full selection_path
        result = fetch_bridge(selection_path)

        return jsonify(result)

    except Exception as e:
        print(f"Error in /get-response: {str(e)}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e), "rowCount": 0, "columns": [], "data": []}), 500
