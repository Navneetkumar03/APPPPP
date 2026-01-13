from flask import Flask
from flask_cors import CORS
from routes.main_routes import main_route_bp

from dotenv import load_dotenv
load_dotenv()


def create_app():
    app = Flask(__name__)

    # Enable CORS for frontend from all origins (or specify specific origins)
    CORS(app, resources={
        r"/*": {
            "origins": ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:*", "http://127.0.0.1:*"],
            "methods": ["GET", "POST", "OPTIONS"],
            "allow_headers": ["Content-Type"]
        }
    })

    # Register all blueprints
    app.register_blueprint(main_route_bp)

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=True)