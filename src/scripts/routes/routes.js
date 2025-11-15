import HomePage from "../pages/home/home-page";
import AddPage from "../pages/add/add-page";
// About page removed
import LoginPage from "../pages/auth/login-page";
import RegisterPage from "../pages/auth/register-page";
import StoragePage from "../pages/storage/storage-page";

const routes = {
  "/": new HomePage(),
  "/add": new AddPage(),
  "/login": new LoginPage(),
  "/register": new RegisterPage(),
  "/storage": new StoragePage(),
};

export default routes;
