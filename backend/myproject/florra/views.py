from django.shortcuts import render
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from django.core.mail import send_mail
import random

from .models import CustomerUser, VerificationOTP
from rest_framework.authtoken.models import Token
from .serializers import CustomerRegisterSerializer, CustomerLoginSerializer

# Create your views here.
class SendOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = request.data.get("email")
        purpose = request.data.get("purpose")  # 'register' or 'reset'

        if not email or not purpose:
            return Response({"message": "Email and purpose required"}, status=status.HTTP_400_BAD_REQUEST)

        if purpose == 'register':
            if CustomerUser.objects.filter(email=email).exists():
                return Response({"message": "Email already registered"}, status=status.HTTP_400_BAD_REQUEST)
        elif purpose == 'reset':
            if not CustomerUser.objects.filter(email=email).exists():
                return Response({"message": "Email not found"}, status=status.HTTP_404_NOT_FOUND)
        else:
            return Response({"message": "Invalid purpose"}, status=status.HTTP_400_BAD_REQUEST)

        # Generate 6-digit OTP
        otp = str(random.randint(100000, 999999))
        
        # Save or update OTP in DB
        VerificationOTP.objects.update_or_create(
            email=email,
            purpose=purpose,
            defaults={"otp": otp, "is_verified": False}
        )

        # Send Email
        subject = f"Your OTP for {purpose.capitalize()}"
        message = f"Your OTP is: {otp}"
        try:
            send_mail(subject, message, 'admin@florra.com', [email], fail_silently=False)
            print(f"DEBUG OTP for {email} ({purpose}): {otp}") # Still print for console backend
            return Response({"message": "OTP sent successfully. Please check your terminal/email."})
        except Exception as e:
            return Response({"message": f"Error sending email: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class CustomerRegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = request.data.get("email")
        otp = request.data.get("otp")
        
        if not email or not otp:
            return Response({"message": "Email and OTP are required"}, status=status.HTTP_400_BAD_REQUEST)

        # Verify OTP
        otp_record = VerificationOTP.objects.filter(email=email, otp=otp, purpose='register').first()
        if not otp_record:
            return Response({"message": "Invalid or expired OTP"}, status=status.HTTP_400_BAD_REQUEST)

        serializer = CustomerRegisterSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            otp_record.delete() # Consume OTP
            return Response({"message": "Account created successfully"}, status=status.HTTP_201_CREATED)
        
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class CustomerLoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = CustomerLoginSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        email = serializer.validated_data["email"]
        password = serializer.validated_data["password"]

        try:
            user = CustomerUser.objects.get(email=email)
            if not user.check_password(password):
                return Response({"message": "Invalid credentials"}, status=status.HTTP_400_BAD_REQUEST)
            
            if not user.is_active:
                return Response({"message": "Account is disabled"}, status=status.HTTP_400_BAD_REQUEST)

            from .models import CustomerToken
            token, _ = CustomerToken.objects.get_or_create(user=user)
            return Response({
                "token": token.key,
                "email": user.email,
                "full_name": user.full_name,
                "user_type": "customer",
                "profile_image": user.profile_image.url if user.profile_image else None
            })
        except CustomerUser.DoesNotExist:
            return Response({"message": "Invalid credentials"}, status=status.HTTP_400_BAD_REQUEST)


class GoogleLoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = request.data.get("email")
        full_name = request.data.get("full_name")

        if not email:
            return Response({"message": "Email is required"}, status=status.HTTP_400_BAD_REQUEST)

        if not full_name:
            full_name = email.split("@")[0].capitalize()

        # Get or create customer user
        user, created = CustomerUser.objects.get_or_create(
            email=email,
            defaults={
                "full_name": full_name,
                "is_active": True
            }
        )
        if created:
            user.set_unusable_password()
            user.save()

        from .models import CustomerToken
        token, _ = CustomerToken.objects.get_or_create(user=user)
        return Response({
            "token": token.key,
            "email": user.email,
            "full_name": user.full_name,
            "user_type": "customer",
            "profile_image": user.profile_image.url if user.profile_image else None
        })


class ResetPasswordOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = request.data.get("email")
        otp = request.data.get("otp")
        new_password = request.data.get("new_password")

        if not all([email, otp, new_password]):
            return Response({"message": "Email, OTP and new password are required"}, status=status.HTTP_400_BAD_REQUEST)

        otp_record = VerificationOTP.objects.filter(email=email, otp=otp, purpose='reset').first()
        if not otp_record:
            return Response({"message": "Invalid or expired OTP"}, status=status.HTTP_400_BAD_REQUEST)

        try:
            user = CustomerUser.objects.get(email=email)
            user.set_password(new_password)
            user.save()
            otp_record.delete()
            return Response({"message": "Password reset successfully"})
        except CustomerUser.DoesNotExist:
            return Response({"message": "User not found"}, status=status.HTTP_404_NOT_FOUND)


class CustomerChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        old_password = request.data.get("old_password")
        new_password = request.data.get("new_password")

        if not old_password or not new_password:
            return Response({"message": "Old and new password required"}, status=status.HTTP_400_BAD_REQUEST)

        user = request.user
        if not user.check_password(old_password):
            return Response({"message": "Incorrect old password"}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(new_password)
        user.save()
        return Response({"message": "Password changed successfully"})


from rest_framework.parsers import MultiPartParser, FormParser

class CustomerUpdateProfileView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        user = request.user
        data = request.data
        
        # Update text fields
        if "full_name" in data:
            user.full_name = data["full_name"]
        if "mobile" in data:
            user.mobile = data["mobile"]
            
        # Update image if provided
        if "profile_image" in request.FILES:
            user.profile_image = request.FILES["profile_image"]
            
        user.save()
        
        return Response({
            "message": "Profile updated successfully",
            "email": user.email,
            "full_name": user.full_name,
            "mobile": user.mobile,
            "profile_image": user.profile_image.url if user.profile_image else None
        }, status=status.HTTP_200_OK)



from rest_framework.views import APIView
from rest_framework.response import Response
from florra_admin.models import Product
from .serializers import ProductSerializer

class ProductListView(APIView):
    def get(self, request):
        category = request.GET.get("category")

        products = Product.objects.all()
        if category:
            products = products.filter(category=category)

        serializer = ProductSerializer(products, many=True, context={'request': request})
        return Response(serializer.data)


from django.db.models import Q
from rest_framework.views import APIView
from rest_framework.response import Response
from florra_admin.models import Product
from .serializers import ProductSerializer

class ProductSearchView(APIView):
    def get(self, request):
        q = request.GET.get("q", "").strip()

        if not q:
            return Response([])

        products = Product.objects.filter(
            Q(tile_name__icontains=q) |
            Q(brand_name__icontains=q) |
            Q(category__icontains=q) |
            Q(size__icontains=q) |
            Q(finish__icontains=q) |
            Q(color__icontains=q)
        )

        serializer = ProductSerializer(products, many=True, context={'request': request})
        return Response(serializer.data)




class ProductDetailView(APIView):
    def get(self, request, pk):
        product = Product.objects.get(id=pk)
        serializer = ProductSerializer(product, context={'request': request})
        return Response(serializer.data)


from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from .models import Quotation
from .serializers import QuotationSerializer


class QuotationCreateView(APIView):
    def post(self, request):
        serializer = QuotationSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(
                {"message": "Quotation created successfully"},
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from .models import Quotation
from .serializers import QuotationSerializer
from django.shortcuts import get_object_or_404


class QuotationDetailView(APIView):

    def get(self, request, quotation_id):
        quotation = get_object_or_404(Quotation, quotation_id=quotation_id)
        serializer = QuotationSerializer(quotation)
        return Response(serializer.data)

    def patch(self, request, quotation_id):
        quotation = get_object_or_404(Quotation, quotation_id=quotation_id)
        serializer = QuotationSerializer(
            quotation, data=request.data, partial=True
        )
        if serializer.is_valid():
            serializer.save()
            return Response(
                {"message": "Quotation updated successfully"},
                status=status.HTTP_200_OK
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.shortcuts import get_object_or_404

from .models import Favorite
from florra_admin.models import Product
from .serializers import FavoriteSerializer


class FavoriteListCreateView(APIView):
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        favorites = Favorite.objects.filter(user=request.user)
        serializer = FavoriteSerializer(favorites, many=True, context={'request': request})
        return Response(serializer.data)

    def post(self, request):
        product_id = request.data.get("product_id")
        if not product_id:
            return Response(
                {"error": "product_id is required"},
                status=status.HTTP_400_BAD_REQUEST
            )

        product = get_object_or_404(Product, id=product_id)

        favorite, created = Favorite.objects.get_or_create(
            user=request.user,
            product=product
        )

        if not created:
            return Response(
                {"message": "Already in favorites"},
                status=status.HTTP_200_OK
            )

        return Response(
            {"message": "Added to favorites"},
            status=status.HTTP_201_CREATED
        )


class FavoriteDeleteView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, product_id):

        favorite = get_object_or_404(
            Favorite,
            user=request.user,
            product_id=product_id
        )
        favorite.delete()

        return Response(
            {"message": "Removed from favorites"},
            status=status.HTTP_200_OK
        )


from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from .models import Notification
from .serializers import NotificationSerializer


class NotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not isinstance(request.user, CustomerUser):
            return Response([], status=status.HTTP_200_OK)

        notif_type = request.GET.get("type")  # quotation / system

        qs = Notification.objects.filter(user=request.user)

        if notif_type in ["quotation", "system"]:
            qs = qs.filter(notification_type=notif_type)

        serializer = NotificationSerializer(
            qs.order_by("-created_at"),
            many=True
        )
        return Response(serializer.data)

    def patch(self, request):
        if not isinstance(request.user, CustomerUser):
            return Response({"error": "Notification not found"}, status=status.HTTP_404_NOT_FOUND)

        notif_id = request.data.get("id")
        if not notif_id:
            return Response({"error": "id required"}, status=status.HTTP_400_BAD_REQUEST)
        try:
            notification = Notification.objects.get(id=notif_id, user=request.user)
            notification.is_read = True
            notification.save()
            return Response({"message": "Notification marked as read"}, status=status.HTTP_200_OK)
        except Notification.DoesNotExist:
            return Response({"error": "Notification not found"}, status=status.HTTP_404_NOT_FOUND)


class MarkAllReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not isinstance(request.user, CustomerUser):
            return Response(
                {"message": "All notifications marked as read"},
                status=status.HTTP_200_OK
            )

        Notification.objects.filter(
            user=request.user,
            is_read=False
        ).update(is_read=True)

        return Response(
            {"message": "All notifications marked as read"},
            status=status.HTTP_200_OK
        )


from rest_framework.views import APIView
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework import status

from .models import Product
from .serializers import ProductSerializer


from .ai.matcher import find_similar_tiles
from rest_framework.parsers import MultiPartParser, FormParser

class AIScanView(APIView):
    """
    Vision-based AI Recommendation (ResNet50 + Color Histogram matching).
    Input: Image File
    Output: Ranked list of products (Exact Match + Related)
    """
    parser_classes = [MultiPartParser, FormParser]
    permission_classes = [AllowAny] 

    def post(self, request):
        import logging
        import numpy as np
        from PIL import Image

        logging.basicConfig(
            filename='debug_matching.log',
            filemode='w',
            format='%(asctime)s - %(message)s',
            level=logging.INFO
        )
        logging.info("--- New Scan Request ---")

        if 'image' not in request.FILES:
            return Response({"error": "No image provided"}, status=status.HTTP_400_BAD_REQUEST)

        image_file = request.FILES.get('image')
        
        # 0. Zero-Shot Validation via FastAPI backend (Extremely Fast)
        try:
            import requests, io
            image_file.seek(0)
            
            # Send heavily resized image to FastAPI to save network and CLIP processing time
            img_val = Image.open(image_file).convert('RGB')
            img_val.thumbnail((256, 256))
            val_bytes = io.BytesIO()
            img_val.save(val_bytes, format='JPEG')
            val_bytes.seek(0)
            
            files = {'file': (image_file.name, val_bytes, 'image/jpeg')}
            # Send to FastAPI on port 8000
            resp = requests.post("http://127.0.0.1:8000/customer/validate_image", files=files, timeout=3)
            if resp.status_code == 200:
                if not resp.json().get("is_tile", True):
                    return Response({"message": "This doesn't look like a tile! Please upload a clear photo of a tile."}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            logging.error(f"Zero-shot validation failed or skipped: {e}")
            pass
        
        # 1. Extract average RGB color from query image for color-guided matching
        avg_rgb = None
        try:
            image_file.seek(0)
            img = Image.open(image_file).convert('RGB')
            avg_img = img.resize((1, 1))
            avg_rgb = np.array(avg_img.getpixel((0, 0)))
            logging.info(f"Query Image Average RGB: {avg_rgb}")
            image_file.seek(0) # Seek back for CNN model input
        except Exception as e:
            logging.error(f"Error extracting image color: {e}")

        # 2. Run CNN texture/shape matcher
        try:
            results = find_similar_tiles(image_file, top_k=50) # Retrieve top 50 candidates to allow color filtering
            logging.info(f"Matcher returned {len(results)} results")
        except Exception as e:
            logging.error(f"Matcher failed: {e}")
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        if not results:
            logging.warning("No vectors found in index or no matches.")
            return Response({"message": "No matching tiles found"}, status=status.HTTP_404_NOT_FOUND)

        # 3. Fetch Product Details and fuse Color similarity
        response_data = []
        
        for filename, score in results:
            filename = str(filename).strip()
            
            # Match product in DB
            product = Product.objects.filter(image__icontains=str(filename)).first()
            if not product and "." in filename:
                name_only = filename.rsplit(".", 1)[0]
                if len(name_only) > 3:
                    product = Product.objects.filter(image__icontains=name_only).first()

            if product:
                # Calculate Color Score
                color_score = 1.0
                if avg_rgb is not None:
                    prod_color = str(product.color).lower().strip()
                    
                    COLOR_RGB_MAP = {
                        'grey': np.array([128, 128, 128]),
                        'gray': np.array([128, 128, 128]),
                        'ash': np.array([128, 128, 128]),
                        'black': np.array([25, 25, 25]),
                        'white': np.array([240, 240, 240]),
                        'blue': np.array([30, 80, 150]),
                        'green': np.array([20, 120, 60]),
                        'brown': np.array([120, 80, 45]),
                        'copper': np.array([180, 110, 60]),
                        'mixed': np.array([128, 128, 128])
                    }
                    
                    target_rgb = COLOR_RGB_MAP.get(prod_color, np.array([128, 128, 128]))
                    
                    # Euclidean distance in RGB space
                    dist = np.linalg.norm(avg_rgb - target_rgb)
                    # Normalised to [0, 1] (Max possible distance is ~441.67)
                    color_score = 1.0 - (dist / 442.0)
                    logging.info(f"  -> Product '{product.tile_name}' (Color: {prod_color}) RGB Dist: {dist:.1f}, Color Score: {color_score:.3f}")

                # Fuse: 15% ResNet texture/shape + 85% pure color similarity!
                combined_score = 0.15 * float(score) + 0.85 * color_score
                logging.info(f"  -> Combined score for '{product.tile_name}': {combined_score:.3f} (CNN: {score:.3f}, Color: {color_score:.3f})")

                data = ProductSerializer(product, context={'request': request}).data
                data['similarity_score'] = round(combined_score, 3)
                
                # Strict validation: If the CNN shape/texture score is too low, it's probably not a tile.
                # If the combined score is also very low, reject it.
                if float(score) < 0.40 or combined_score < 0.60:
                    continue
                
                if combined_score > 0.88:
                    data['match_type'] = "EXACT MATCH"
                elif combined_score > 0.75:
                    data['match_type'] = "SIMILAR"
                else:
                    data['match_type'] = "RELATED"
                
                response_data.append(data)

        if not response_data:
            logging.warning("All matcher results failed DB lookup.")
            return Response({"message": "No matching tiles found"}, status=status.HTTP_404_NOT_FOUND)

        # Re-sort results dynamically based on fused color score descending
        response_data.sort(key=lambda x: x['similarity_score'], reverse=True)
        
        # Keep top 6
        response_data = response_data[:6]

        return Response(response_data)



class CustomerChatView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        user_message = request.data.get("message", "").lower()
        
        # Basic logic - can be expanded with real AI/NLP later
        if any(word in user_message for word in ["hi", "hello", "hey"]):
            reply = "Hello! I'm your Florra Assistant. I can help you find the perfect tiles, check prices, or track your quotes. How can I assist you today?"
        
        elif "price" in user_message or "cost" in user_message:
            from .models import Product
            products = Product.objects.all()[:3]
            reply = "Our prices vary by material and finish. For example:\n"
            for p in products:
                reply += f"• {p.name}: ${p.price_per_sq_ft} per sq ft\n"
            reply += "\nYou can see all prices in our catalog!"

        elif "stock" in user_message or "available" in user_message:
            reply = "Most of our premium collection is currently in stock. If you have a specific tile in mind (like 'Carrara' or 'Slate'), let me know and I'll check the exact availability for you."

        elif "recommend" in user_message or "suggest" in user_message or "best" in user_message:
            reply = "Based on current trends, I recommend our **Carrara White Marble** for a classic look or **Charcoal Slate** for a modern industrial feel. Would you like to see them in the catalog?"

        elif "quote" in user_message or "quotation" in user_message:
            reply = "You can request a personalized quotation by clicking the 'Request Quote' button on any product page. Once requested, our team will get back to you within 24 hours."

        elif "contact" in user_message or "support" in user_message:
            reply = "You can reach our support team at support@florra.com or call us at +1-800-FLORRA."

        elif "thank" in user_message:
            reply = "You're very welcome! Is there anything else I can help you with?"

        else:
            reply = "That's interesting! I'm still learning, but I can certainly help you with tile selection, pricing, or quotations. Try asking 'What are your best marble tiles?'"

        return Response({"reply": reply})
